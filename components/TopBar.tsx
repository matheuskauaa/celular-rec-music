'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  Share2,
  MoreHorizontal,
  Repeat,
  Link2,
  Video,
  Check,
  Moon,
  Sun,
  Info,
  Home,
  Tv,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface TopBarProps {
  headerKicker?: string;
  headerBrand?: string;
  isLooping: boolean;
  isDark: boolean;
  hasVideo?: boolean;
  onToggleLoop: () => void;
  onToggleTheme: () => void;
  onShare: () => void;
  onBackClick: () => void;
  onOpenSessionInfo: () => void;
  onOpenVideo: () => void;
  onOpenPresentation?: () => void;
  copiedRecently: boolean;
  previewMode?: boolean;
}

export default function TopBar({
  headerKicker = 'GRAVAÇÃO AO VIVO',
  headerBrand = 'REC Music',
  isLooping,
  isDark,
  hasVideo = true,
  onToggleLoop,
  onToggleTheme,
  onShare,
  onBackClick,
  onOpenSessionInfo,
  onOpenVideo,
  onOpenPresentation,
  copiedRecently,
  previewMode = false,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header
      className={`${
        previewMode ? 'sticky top-0' : 'fixed top-0 inset-x-0 pt-safe'
      } z-40 bg-surface/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/40 dark:border-[#2A2420] transition-colors`}
    >
      <div className="h-14 px-4 flex items-center justify-between max-w-5xl mx-auto">
        <button
          type="button"
          onClick={onBackClick}
          aria-label={previewMode ? 'Detalhes da sessão' : 'Voltar ao catálogo'}
          className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] active:scale-95 transition-all cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2} />
        </button>

        <div className="flex flex-col items-center text-center select-none min-w-0 px-2">
          <span className="font-condensed text-[11px] uppercase tracking-[0.14em] text-secondary dark:text-[#E85D24] font-bold leading-none truncate max-w-[170px]">
            {headerKicker}
          </span>
          <span className="font-sans text-[13px] text-on-surface/90 dark:text-[#F5F1ED]/90 font-semibold tracking-tight mt-0.5 leading-tight truncate max-w-[170px]">
            {headerBrand}
          </span>
        </div>

        <div className="flex items-center gap-0.5 -mr-2 relative" ref={menuRef}>
          {onOpenPresentation && (
            <button
              type="button"
              onClick={onOpenPresentation}
              aria-label="Modo apresentação (TV)"
              title="Modo Apresentação (TV)"
              className="hidden md:flex w-11 h-11 rounded-full items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container-low dark:hover:bg-[#221D1A] active:scale-95 transition-all cursor-pointer"
            >
              <Tv className="w-5 h-5" strokeWidth={1.9} />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={isDark ? 'Modo claro' : 'Modo escuro'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] active:scale-95 transition-all cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-[#E85D24]" strokeWidth={2} />
            ) : (
              <Moon className="w-5 h-5" strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={onShare}
            aria-label="Compartilhar sessão"
            className="w-11 h-11 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] active:scale-95 transition-all cursor-pointer"
          >
            {copiedRecently ? (
              <Check className="w-5 h-5 text-secondary dark:text-[#E85D24]" strokeWidth={2.2} />
            ) : (
              <Share2 className="w-5 h-5" strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Mais opções"
            aria-expanded={menuOpen}
            className="w-11 h-11 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] active:scale-95 transition-all cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" strokeWidth={2} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-1 top-12 w-64 rounded-2xl bg-white dark:bg-[#1C1816] border border-outline/70 dark:border-[#2C2622] shadow-[0_14px_34px_-8px_rgba(26,24,23,0.16)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.65)] p-1.5 z-50"
              >
                <button
                  type="button"
                  onClick={() => {
                    onToggleTheme();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {isDark ? (
                      <Sun className="w-4 h-4 text-[#E85D24]" />
                    ) : (
                      <Moon className="w-4 h-4 text-secondary" />
                    )}
                    {isDark ? 'Modo Claro' : 'Modo Escuro'}
                  </span>
                  <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-secondary dark:text-[#E85D24]">
                    {isDark ? 'Dark' : 'Light'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onToggleLoop();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Repeat className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    Repetir medley
                  </span>
                  <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-secondary dark:text-[#E85D24]">
                    {isLooping ? 'Ativo' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onShare();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                >
                  <Link2 className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                  Copiar link com minutagem
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSessionInfo();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                >
                  <Info className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                  Ficha da gravação
                </button>

                {hasVideo && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenVideo();
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                  >
                    <Video className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    Abrir culto em vídeo
                  </button>
                )}

                {onOpenPresentation && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenPresentation();
                    }}
                    className="hidden md:flex w-full min-h-[44px] px-3 rounded-xl items-center gap-2.5 text-left text-[13px] font-medium text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#26201D] transition-colors cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    Modo Apresentação (TV)
                  </button>
                )}

                {!previewMode && (
                  <>
                    <div className="my-1 border-t border-outline/40 dark:border-[#2C2622]" />
                    <Link
                      href="/"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-semibold text-secondary dark:text-[#E85D24] hover:bg-secondary/10 transition-colors"
                    >
                      <Home className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                      Voltar ao início
                    </Link>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
