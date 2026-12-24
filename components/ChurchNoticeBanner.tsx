'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, BellRing, Info, ListMusic, Mic2, X, Calendar, ArrowLeft } from 'lucide-react';
import {
  ChurchRecado,
  formatRecadoCountdown,
  formatRecadoGlassLabel,
  formatRecadoShortWeekday,
  getRecadoCropImgStyle,
  getRecadoDayBannerText,
  getRecadoPalette,
  getRecadoWeekdayLabel,
  getTrackingClass,
  getUpcomingRecados,
  normalizeCalendarWeekdaySize,
  parseRecadoTimestamp,
} from '@/lib/recados-types';
import { CHURCH_LOGO_URL } from './WorshipUIHelpers';

export const RECADO_REMINDERS_STORAGE_KEY = 'rec-music-recado-reminders-v1';
export const RECADO_BANNER_SEEN_KEY = 'rec-music-recado-banner-seen-v1';

export function readSavedRecadoReminders(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECADO_REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveRecadoReminder(id: string): string[] {
  const current = readSavedRecadoReminders();
  const next = current.includes(id) ? current : [...current, id];
  try {
    localStorage.setItem(RECADO_REMINDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export function getTodayLocalKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function hasSeenBannerToday(recadoId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(RECADO_BANNER_SEEN_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    return parsed?.date === getTodayLocalKey() && Array.isArray(parsed.ids)
      ? parsed.ids.includes(recadoId)
      : false;
  } catch {
    return false;
  }
}

export function markBannerSeenToday(recadoId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const today = getTodayLocalKey();
    const raw = localStorage.getItem(RECADO_BANNER_SEEN_KEY);
    let ids: string[] = [];
    if (raw) {
      const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
      if (parsed?.date === today && Array.isArray(parsed.ids)) {
        ids = parsed.ids;
      }
    }
    if (!ids.includes(recadoId)) {
      ids = [...ids, recadoId];
    }
    localStorage.setItem(
      RECADO_BANNER_SEEN_KEY,
      JSON.stringify({ date: today, ids })
    );
  } catch {
    // Ignore storage error
  }
}

export function ChurchBannerVisual({
  recado,
  nowMs,
  canClose,
  progressPct,
  isReminded,
  reminderToast,
  showControls = true,
  isUnlimited = false,
  compactPreview = false,
  onClose,
  onGoToSong,
  onRemind,
  onPlayPlaylist,
  onOpenCalendar,
}: {
  recado: ChurchRecado;
  nowMs: number;
  canClose: boolean;
  progressPct?: number;
  isReminded?: boolean;
  reminderToast?: string | null;
  showControls?: boolean;
  isUnlimited?: boolean;
  compactPreview?: boolean;
  onClose?: () => void;
  onGoToSong?: () => void;
  onRemind?: () => void;
  onPlayPlaylist?: () => void;
  onOpenCalendar?: () => void;
}) {
  const palette = getRecadoPalette(recado.palettePreset);
  const bottomBgColor = recado.customBgColor || palette.secondary;
  const topLabel = getRecadoDayBannerText(recado, nowMs);
  const countdown = formatRecadoCountdown(recado, nowMs);
  const shortWhen = formatRecadoShortWeekday(recado, nowMs);
  const trackingClass = getTrackingClass(recado.titleTracking);
  const coverSrc = recado.imageUrl?.trim() || CHURCH_LOGO_URL;
  const cropStyle = getRecadoCropImgStyle(recado.bannerCrop);

  const titleScale = compactPreview ? 0.72 : 1;
  const effectiveTitlePx = Math.round(
    Math.max(22, recado.titleFontSizePx * titleScale)
  );
  const effectiveSubPx = Math.round(
    Math.max(10, recado.subtitleSizePx * titleScale)
  );

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between select-none ${
        compactPreview ? 'rounded-[28px]' : ''
      }`}
      style={{ backgroundColor: bottomBgColor }}
    >
      {/* Background image (sharp top -> blurred bottom transition with custom zoom & X/Y crop) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coverSrc}
        alt={recado.title}
        referrerPolicy="no-referrer"
        decoding="sync"
        style={cropStyle}
        className="absolute inset-0 w-full h-full object-cover"
      />

      {/* Progressive blur layer covering lower half seamlessly */}
      <div
        className="absolute inset-x-0 bottom-0 h-[58%] backdrop-blur-2xl pointer-events-none"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 38%, black 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 38%, black 100%)',
        }}
      />

      {/* Gentle top black gradient for crisp "Amanhã tem culto" / "Hoje tem culto" */}
      <div className="absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-black/55 via-black/22 to-transparent pointer-events-none" />

      {/* Atmospheric bottom tint matching custom chosen color or palette */}
      <div
        className="absolute inset-x-0 bottom-0 h-[62%] pointer-events-none"
        style={{
          background: recado.customBgColor
            ? `linear-gradient(to top, ${bottomBgColor}F2 0%, ${bottomBgColor}99 42%, transparent 100%)`
            : `linear-gradient(to top, ${bottomBgColor}E8 0%, ${palette.primary}55 48%, transparent 100%)`,
        }}
      />

      {/* Top row: centered bold white text + X appearing only after 2s (or right away in unlimited mode) */}
      <div className="relative z-20 pt-safe">
        <div className="relative px-5 pt-6 pb-1 flex items-center justify-center min-h-[60px]">
          <span className="font-sans text-[17px] sm:text-[19px] font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] text-center">
            {topLabel}
          </span>

          {showControls && (
            <AnimatePresence>
              {canClose && onClose && (
                <motion.button
                  key="recado-close-x"
                  type="button"
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.72 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  onClick={onClose}
                  aria-label="Fechar recado"
                  className="absolute right-4 top-1/2 -translate-y-1/2 mt-2 w-10 h-10 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-xl border border-white/30 text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={2.2} />
                </motion.button>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Bottom copy + side-by-side glass pills + 3 glass buttons + optional "Ir para a música" pill */}
      <div
        className={`relative z-20 px-5 ${
          compactPreview ? 'pb-5' : 'pb-safe pb-8'
        } flex flex-col items-center text-center gap-3`}
      >
        {/* Countdown small crisp white label above subtitle */}
        {countdown && (
          <span className="font-sans text-[12px] font-semibold text-white/95 tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)] tabular-nums">
            {countdown}
          </span>
        )}

        {/* Prefix + Bold Main Title */}
        <div className="flex flex-col items-center max-w-full">
          {recado.prefixLabel && (
            <span
              className="font-sans font-medium text-white/90 leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
              style={{ fontSize: `${effectiveSubPx}px` }}
            >
              {recado.prefixLabel}
            </span>
          )}
          <h2
            className={`font-display uppercase text-white leading-[0.98] ${trackingClass} drop-shadow-[0_4px_20px_rgba(0,0,0,0.55)]`}
            style={{ fontSize: `${effectiveTitlePx}px` }}
          >
            {recado.title}
          </h2>
        </div>

        {/* Always side-by-side on a single row across both mobile & notebook */}
        <div className="flex flex-nowrap items-center justify-center gap-2 pt-0.5 max-w-full">
          {recado.preacher && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/16 backdrop-blur-xl border border-white/28 text-white text-[11.5px] font-sans font-semibold shadow-sm min-w-0 max-w-[60%]">
              <Mic2 className="w-3.5 h-3.5 text-white/90 shrink-0" />
              <span className="truncate">{recado.preacher}</span>
            </div>
          )}

          {shortWhen && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/16 backdrop-blur-xl border border-white/28 text-white text-[11.5px] font-sans font-semibold shadow-sm whitespace-nowrap shrink-0 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-white/90 shrink-0" />
              <span>{shortWhen}</span>
            </div>
          )}
        </div>

        {/* Inline reminder toast */}
        <AnimatePresence>
          {reminderToast && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="px-3.5 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white text-[11.5px] font-sans font-medium"
            >
              {reminderToast}
            </motion.p>
          )}
        </AnimatePresence>

        {/* 3 Glass action buttons matching the 3 bottom circles in the reference */}
        {showControls && (
          <div className="flex items-center justify-center gap-5 pt-1">
            <button
              type="button"
              onClick={onRemind}
              aria-label="Me lembrar 2 horas antes"
              title="Me lembrar 2 horas antes"
              className={`w-13 h-13 rounded-full backdrop-blur-xl border flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
                isReminded
                  ? 'bg-white text-[#1A1817] border-white shadow-lg'
                  : 'bg-white/18 hover:bg-white/28 text-white border-white/30'
              }`}
            >
              {isReminded ? (
                <BellRing className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={onPlayPlaylist}
              aria-label="Abrir playlist deste culto"
              title="Abrir playlist"
              className="relative w-16 h-16 rounded-full bg-white/24 hover:bg-white/34 backdrop-blur-xl border border-white/45 text-white flex items-center justify-center shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45)] transition-all cursor-pointer active:scale-92"
            >
              <ListMusic className="w-6.5 h-6.5 text-white" strokeWidth={2.2} />
              {!isUnlimited && typeof progressPct === 'number' && (
                <svg
                  className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                  viewBox="0 0 64 64"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="29.5"
                    fill="none"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="29.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 29.5}`}
                    strokeDashoffset={`${2 * Math.PI * 29.5 * (1 - Math.max(0, Math.min(1, progressPct / 100)))}`}
                  />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCalendar}
              aria-label="Ver agenda da igreja"
              title="Agenda da Igreja"
              className="w-13 h-13 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-xl border border-white/30 text-white flex items-center justify-center transition-all cursor-pointer active:scale-90"
            >
              <Calendar className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* After 2s: smooth animated glass pill "Ir para a música" */}
        {showControls && !isUnlimited && (
          <div className="min-h-[46px] flex items-center justify-center pt-1">
            <AnimatePresence>
              {canClose && onGoToSong && (
                <motion.button
                  key="recado-go-song"
                  type="button"
                  initial={{ opacity: 0, y: 12, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  onClick={onGoToSong}
                  className="h-11 px-6 rounded-full bg-white/22 hover:bg-white/32 backdrop-blur-xl border border-white/35 text-white font-sans text-[13.5px] font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Ir para a música
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

export function GlassWeekdayText({
  text,
  sizePct = 100,
}: {
  text: string;
  sizePct?: number;
}) {
  const safeScale = normalizeCalendarWeekdaySize(sizePct) / 100;
  // Auto-fit base size to container width so 5-7 letter weekdays span edge-to-edge cleanly
  const charCount = Math.max(4, text.length);
  const baseCqw = Math.min(31.5, Math.max(22, 168 / charCount));
  const computedCqw = Number((baseCqw * safeScale).toFixed(2));

  const sharedTypography: React.CSSProperties = {
    fontSize: `${computedCqw}cqw`,
    lineHeight: 0.78,
    letterSpacing: '-0.032em',
    fontWeight: 600,
  };

  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 -bottom-[0.07em] z-10 pointer-events-none flex items-end justify-center overflow-hidden px-2"
    >
      <div className="relative inline-flex items-end justify-center whitespace-nowrap">
        {/* Layer 1: translucent frosted milky gradient fill matching liquid glass reference */}
        <span
          className="font-sans select-none whitespace-nowrap"
          style={{
            ...sharedTypography,
            backgroundImage:
              'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.28) 44%, rgba(255,255,255,0.18) 76%, rgba(255,255,255,0.26) 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
            filter:
              'drop-shadow(0 6px 18px rgba(0,0,0,0.34)) drop-shadow(0 -1px 1px rgba(255,255,255,0.32))',
          }}
        >
          {text}
        </span>

        {/* Layer 2: crisp beveled glass rim stroke with brighter top reflection */}
        <span
          className="font-sans select-none whitespace-nowrap absolute inset-0"
          style={{
            ...sharedTypography,
            color: 'transparent',
            WebkitTextFillColor: 'transparent',
            WebkitTextStroke: '1.35px rgba(255,255,255,0.72)',
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 48%, rgba(0,0,0,0.68) 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 48%, rgba(0,0,0,0.68) 100%)',
          }}
        >
          {text}
        </span>

        {/* Layer 3: subtle inner glossy highlight sheen across upper contour */}
        <span
          className="font-sans select-none whitespace-nowrap absolute inset-0"
          style={{
            ...sharedTypography,
            backgroundImage:
              'linear-gradient(180deg, rgba(255,255,255,0.58) 0%, rgba(255,255,255,0.06) 36%, transparent 65%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
}

export function ChurchCalendarCard({
  recado,
  onClick,
  compactPreview = false,
}: {
  recado: ChurchRecado;
  onClick?: () => void;
  compactPreview?: boolean;
}) {
  const palette = getRecadoPalette(recado.palettePreset);
  const bgColor = recado.customBgColor || palette.secondary;
  const coverSrc = recado.imageUrl?.trim() || CHURCH_LOGO_URL;
  const cropStyle = getRecadoCropImgStyle(recado.calendarCrop);
  const glassLabel = formatRecadoGlassLabel(recado);
  const weekdayLabel = getRecadoWeekdayLabel(recado);
  const weekdaySize = normalizeCalendarWeekdaySize(recado.calendarWeekdaySize);

  const inner = (
    <div
      className={`group relative w-full ${
        compactPreview
          ? 'aspect-[16/10.5] rounded-[24px]'
          : 'aspect-[16/10.8] sm:aspect-[16/10.2] rounded-[28px]'
      } overflow-hidden shadow-[0_18px_42px_-14px_rgba(0,0,0,0.6)] border border-white/15 select-none`}
      style={{
        backgroundColor: bgColor,
        containerType: 'inline-size',
      }}
    >
      {/* Adapted photo with zoom & X/Y framing */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coverSrc}
        alt={glassLabel || recado.title}
        referrerPolicy="no-referrer"
        loading={compactPreview ? 'eager' : 'lazy'}
        style={cropStyle}
        className="absolute inset-0 w-full h-full object-cover"
      />

      {/* Subtle legibility washes */}
      <div className="absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-black/38 via-black/12 to-transparent pointer-events-none" />
      <div
        className="absolute inset-x-0 bottom-0 h-[56%] pointer-events-none"
        style={{
          background: `linear-gradient(to top, ${bgColor}9E 0%, rgba(0,0,0,0.22) 48%, transparent 100%)`,
        }}
      />

      {/* Top-left discrete liquid glass pill: Subtítulo + Título */}
      {glassLabel && (
        <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 z-10 max-w-[82%] px-4 py-1.5 rounded-full bg-white/[0.16] backdrop-blur-xl border border-white/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.58),inset_0_-1px_1px_rgba(255,255,255,0.18),0_6px_18px_rgba(0,0,0,0.22)]">
          <span className="font-sans text-[12px] sm:text-[13px] font-semibold text-white tracking-tight truncate block drop-shadow-[0_1px_4px_rgba(0,0,0,0.3)]">
            {glassLabel}
          </span>
        </div>
      )}

      {/* Giant liquid-glass weekday matching reference image */}
      <GlassWeekdayText text={weekdayLabel} sizePct={weekdaySize} />
    </div>
  );

  if (!onClick) return inner;

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left cursor-pointer active:scale-[0.98] transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-white/75 rounded-[28px]"
    >
      {inner}
    </button>
  );
}

export function ChurchCalendarOverlay({
  recados,
  onSelectRecado,
  onOpenChurchInfo,
  onClose,
}: {
  recados: ChurchRecado[];
  onSelectRecado: (recado: ChurchRecado) => void;
  onOpenChurchInfo?: () => void;
  onClose: () => void;
}) {
  const [nowMs] = useState(() => Date.now());
  const upcoming = useMemo(
    () => getUpcomingRecados(recados, nowMs),
    [recados, nowMs]
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Semana da Igreja"
      className="fixed inset-0 z-[155] bg-[#0B0A09]/92 backdrop-blur-2xl flex flex-col overflow-hidden"
    >
      <div className="pt-safe border-b border-white/10">
        <div className="px-5 pt-7 pb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar"
              className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-[24px] leading-none uppercase tracking-wide text-white truncate">
                Semana da Igreja
              </h2>
            </div>
          </div>

          {onOpenChurchInfo && (
            <button
              type="button"
              onClick={onOpenChurchInfo}
              className="h-9 px-3.5 rounded-full bg-white/[0.14] hover:bg-white/[0.22] backdrop-blur-xl border border-white/30 text-white font-sans text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5 text-white/90" />
              <span>Saiba mais</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-24 pb-safe">
        {upcoming.length === 0 ? (
          <div className="max-w-md mx-auto py-16 text-center flex flex-col items-center gap-3 text-white/75">
            <Calendar className="w-8 h-8 text-[#FF8A5B]" />
            <p className="font-sans text-[14px]">
              Nenhum recado ou evento pendente na agenda da igreja.
            </p>
          </div>
        ) : (
          <div className="max-w-[460px] sm:max-w-[540px] mx-auto flex flex-col gap-4 sm:gap-5">
            {upcoming.map((item) => (
              <ChurchCalendarCard
                key={item.id}
                recado={item}
                onClick={() => onSelectRecado(item)}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function ChurchNoticeBanner({
  recado,
  allRecados,
  unlimited = false,
  onDismiss,
  onPlayTargetPlaylist,
  onOpenChurchInfo,
}: {
  recado: ChurchRecado;
  allRecados: ChurchRecado[];
  unlimited?: boolean;
  onDismiss: () => void;
  onPlayTargetPlaylist: (recado: ChurchRecado) => void;
  onOpenChurchInfo?: () => void;
}) {
  const [activeRecado, setActiveRecado] = useState<ChurchRecado>(recado);
  const [isUnlimited, setIsUnlimited] = useState<boolean>(unlimited);
  const [showCalendar, setShowCalendar] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [remindedIds, setRemindedIds] = useState<string[]>(() =>
    readSavedRecadoReminders()
  );
  const [reminderToast, setReminderToast] = useState<string | null>(null);

  const AUTO_CLOSE_MS = 10000;
  const LOCK_MS = 2000;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Countdown tick every 30s for displayed "Faltam Xh Ymin"
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // 2s lock + 10s auto-close timer (only when NOT unlimited & calendar is closed)
  useEffect(() => {
    if (isUnlimited || showCalendar) return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const diff = Date.now() - started;
      setElapsedMs(diff);
      if (diff >= AUTO_CLOSE_MS) {
        window.clearInterval(tick);
        onDismiss();
      }
    }, 80);
    return () => window.clearInterval(tick);
  }, [isUnlimited, showCalendar, onDismiss]);

  const canClose = isUnlimited || elapsedMs >= LOCK_MS;
  const progressPct = isUnlimited
    ? 0
    : Math.min(100, (elapsedMs / AUTO_CLOSE_MS) * 100);
  const isReminded = remindedIds.includes(activeRecado.id);

  const handleRemind = async () => {
    const next = saveRecadoReminder(activeRecado.id);
    setRemindedIds(next);

    let message =
      'Lembrete ativado! A notificação chegará 2 horas antes do culto.';
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') {
            message =
              'Lembrete salvo aqui no app para 2 horas antes do culto.';
          }
        } catch {
          message = 'Lembrete salvo aqui no app para 2 horas antes do culto.';
        }
      } else if (Notification.permission === 'denied') {
        message =
          'Ative notificações no navegador. Lembrete salvo para 2h antes do culto.';
      } else {
        const eventTs = parseRecadoTimestamp(activeRecado);
        const notifyInMs = eventTs - 2 * 60 * 60 * 1000 - Date.now();
        if (notifyInMs > 0 && notifyInMs <= 24 * 60 * 60 * 1000) {
          window.setTimeout(() => {
            try {
              new Notification(
                `${activeRecado.prefixLabel ? `${activeRecado.prefixLabel} ` : ''}${activeRecado.title}`,
                {
                  body: `Começa às ${activeRecado.timeStr}${
                    activeRecado.preacher ? ` · ${activeRecado.preacher}` : ''
                  }`,
                }
              );
            } catch {
              // Ignore notification error
            }
          }, notifyInMs);
        }
      }
    }
    setReminderToast(message);
    window.setTimeout(() => setReminderToast(null), 4200);
  };

  if (showCalendar) {
    return (
      <ChurchCalendarOverlay
        recados={allRecados}
        onOpenChurchInfo={onOpenChurchInfo}
        onClose={() => setShowCalendar(false)}
        onSelectRecado={(selected) => {
          setActiveRecado(selected);
          setIsUnlimited(true);
          setShowCalendar(false);
        }}
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-label={`${activeRecado.prefixLabel} ${activeRecado.title}`}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-[#0B0908]"
    >
      {/* Blurred ambient background for desktop/notebook */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeRecado.imageUrl || CHURCH_LOGO_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="hidden md:block absolute inset-0 w-full h-full object-cover blur-3xl opacity-35 scale-110 pointer-events-none"
      />
      <div className="hidden md:block absolute inset-0 bg-black/45 pointer-events-none" />

      {/* Locked 9:16 portrait frame on notebook so image crop, text, pills & buttons match mobile 1:1 */}
      <div className="relative z-10 w-full h-full md:h-[min(92vh,840px)] md:w-auto md:aspect-[9/16] md:max-w-[94vw] md:rounded-[34px] md:overflow-hidden md:shadow-[0_36px_90px_-15px_rgba(0,0,0,0.85)] md:ring-1 md:ring-white/15">
        <ChurchBannerVisual
          recado={activeRecado}
          nowMs={nowMs}
          canClose={canClose}
          progressPct={progressPct}
          isReminded={isReminded}
          reminderToast={reminderToast}
          isUnlimited={isUnlimited}
          onClose={onDismiss}
          onGoToSong={onDismiss}
          onRemind={() => void handleRemind()}
          onPlayPlaylist={() => onPlayTargetPlaylist(activeRecado)}
          onOpenCalendar={() => setShowCalendar(true)}
        />
      </div>
    </motion.div>
  );
}
