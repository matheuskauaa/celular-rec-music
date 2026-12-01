'use client';

import { Fragment, useCallback, useRef, useState } from 'react';
import { Church, Moon, Sun } from 'lucide-react';

export const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';
export const CHURCH_INSTAGRAM_URL = 'https://www.instagram.com/recalagoas/';

export function WorshipTitleParts({
  parts,
  plusClassName = 'text-[#E85D24]',
}: {
  parts: string[];
  plusClassName?: string;
}) {
  return (
    <>
      {parts.map((part, idx) => (
        <Fragment key={`${idx}-${part}`}>
          {idx > 0 && <span className={plusClassName}> + </span>}
          {part}
        </Fragment>
      ))}
    </>
  );
}

export function WorshipTitleText({
  title,
  plusClassName = 'text-[#E85D24]',
}: {
  title: string;
  plusClassName?: string;
}) {
  const parts = title.split(/\s+\+\s+/);
  if (parts.length <= 1) return <>{title}</>;
  return <WorshipTitleParts parts={parts} plusClassName={plusClassName} />;
}

export function ChurchLogoBadge({
  sizeClass = 'w-11 h-11',
  className = '',
}: {
  sizeClass?: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-white/95 ring-1 ring-black/15 flex items-center justify-center shrink-0 shadow-sm ${className}`}
      >
        <Church className="w-5 h-5 text-[#C2410C]" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-[#ECE7E1] ring-1 ring-white/40 p-0.5 flex items-center justify-center shrink-0 shadow-sm overflow-hidden ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={CHURCH_LOGO_URL}
        alt="Logo oficial da Igreja Reviver Em Cristo"
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover rounded-full"
      />
    </div>
  );
}

interface AppTopHeaderProps {
  variant?: 'overlay' | 'surface';
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenChurchModal: () => void;
  subtitle?: string;
}

export function AppTopHeader({
  variant = 'surface',
  isDark,
  onToggleTheme,
  onOpenChurchModal,
  subtitle = 'Igreja Reviver Em Cristo',
}: AppTopHeaderProps) {
  const isOverlay = variant === 'overlay';

  return (
    <header
      className={
        isOverlay
          ? 'relative z-30 w-full pt-safe bg-gradient-to-b from-black/70 via-black/30 to-transparent'
          : 'relative z-30 w-full pt-safe bg-gradient-to-b from-black/[0.15] via-black/[0.05] to-transparent dark:from-black/75 dark:via-black/30 dark:to-transparent'
      }
    >
      <div
        className={`${
          isOverlay ? 'max-w-7xl' : 'max-w-5xl'
        } mx-auto w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-3.5 flex items-center justify-between gap-4`}
      >
        {/* Esquerda: Logo circular da igreja + Botão circular tema */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenChurchModal}
            aria-label="Sobre a Igreja Reviver Em Cristo"
            title="Igreja Reviver Em Cristo"
            className="rounded-full active:scale-95 transition-transform cursor-pointer focus:outline-none"
          >
            <ChurchLogoBadge sizeClass="w-11 h-11" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={isDark ? 'Modo Claro' : 'Modo Escuro'}
            className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 ${
              isOverlay
                ? 'bg-black/35 hover:bg-black/50 backdrop-blur-md border border-white/25 text-white shadow-sm'
                : 'bg-white/85 dark:bg-[#191614] hover:bg-surface-container dark:hover:bg-[#221D1A] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] shadow-xs'
            }`}
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px] text-[#FF8A5B]" />
            ) : (
              <Moon
                className={`w-[18px] h-[18px] ${
                  isOverlay ? 'text-white fill-white' : 'text-[#1A1817] fill-[#1A1817]'
                }`}
              />
            )}
          </button>
        </div>

        {/* Direita: REC MUSIC + Igreja Reviver Em Cristo (clicável -> abre popup da igreja) */}
        <button
          type="button"
          onClick={onOpenChurchModal}
          aria-label="Abrir informações da Igreja Reviver Em Cristo"
          className="flex flex-col items-end text-right leading-none active:scale-95 transition-transform cursor-pointer shrink-0"
        >
          <span
            className={`font-display text-[22px] sm:text-[24px] tracking-wide uppercase flex items-center gap-1 ${
              isOverlay ? 'text-white drop-shadow-sm' : 'text-on-surface dark:text-[#F5F1ED]'
            }`}
          >
            <span className="text-[#E85D24]">REC</span>
            <span>MUSIC</span>
          </span>
          <span
            className={`font-sans text-[11px] font-medium tracking-tight mt-0.5 ${
              isOverlay
                ? 'text-white/85 drop-shadow-xs'
                : 'text-on-surface-variant dark:text-[#A69D95]'
            }`}
          >
            {subtitle}
          </span>
        </button>
      </div>
    </header>
  );
}

/**
 * Lightweight long-press handler for worship cards/rows.
 * Triggers `onTrigger` after 420ms hold (unless user scrolls/moves > 10px),
 * or on desktop right-click (`contextmenu`), and cleanly suppresses the trailing click.
 */
export function useLongPressWorship<T>(
  item: T | undefined,
  onTrigger: (item: T) => void
) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!item || e.button === 2) return;
      triggeredRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };
      timerRef.current = setTimeout(() => {
        triggeredRef.current = true;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // Ignore vibration failure
          }
        }
        onTrigger(item);
      }, 420);
    },
    [item, onTrigger]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!startPosRef.current) return;
      const dx = Math.abs(e.clientX - startPosRef.current.x);
      const dy = Math.abs(e.clientY - startPosRef.current.y);
      if (dx > 10 || dy > 10) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const onPointerUp = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onPointerCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!item) return;
      e.preventDefault();
      clearTimer();
      triggeredRef.current = true;
      onTrigger(item);
    },
    [clearTimer, item, onTrigger]
  );

  const consumeTriggeredClick = useCallback((e: React.MouseEvent) => {
    if (triggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    longPressBind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onContextMenu,
    },
    consumeTriggeredClick,
  };
}
