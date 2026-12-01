'use client';

import { useEffect, useRef } from 'react';
import {
  X,
  Disc3,
  GripVertical,
  Trash2,
  Shuffle,
  ListMusic,
} from 'lucide-react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import { CatalogNavItem } from '@/lib/shuffle-queue';
import { WorshipTitleText } from './WorshipUIHelpers';

function QueueSheetRow({
  item,
  index,
  isCurrent,
  totalCount,
  onSelect,
  onRemove,
  onDragCommit,
}: {
  item: CatalogNavItem;
  index: number;
  isCurrent: boolean;
  totalCount: number;
  onSelect: () => void;
  onRemove: () => void;
  onDragCommit: () => void;
}) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={dragControls}
      onDragEnd={onDragCommit}
      whileDrag={{ scale: 1.02, zIndex: 20 }}
      className={`w-full px-3 py-2.5 rounded-2xl border backdrop-blur-md flex items-center justify-between gap-2.5 transition-colors select-none ${
        isCurrent
          ? 'bg-[#D94E18]/28 border-[#E85D24]/75 shadow-sm'
          : 'bg-white/[0.09] border-white/12 hover:bg-white/[0.14]'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer py-0.5"
      >
        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#181B1E] border border-white/10 shrink-0">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.imageUrl}
              alt={item.singer}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2B201B] to-[#16181A]">
              <Disc3 className="w-5 h-5 text-[#E85D24]" />
            </div>
          )}
          <span
            className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[9px] font-condensed font-bold tabular-nums leading-tight ${
              isCurrent
                ? 'bg-[#D94E18] text-white'
                : 'bg-black/75 text-white/90'
            }`}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-sans text-[13.5px] sm:text-[14px] font-bold uppercase text-white truncate">
            <WorshipTitleText title={item.title} />
          </div>
          <div className="font-sans text-[11.5px] text-white/70 truncate flex items-center gap-1.5 mt-0.5">
            <span className="truncate">{item.singer}</span>
            {isCurrent && (
              <span className="font-condensed text-[10px] uppercase tracking-wider font-bold text-[#FF8A5B] shrink-0">
                · Tocando agora
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onRemove}
          disabled={isCurrent || totalCount <= 1}
          aria-label={`Remover ${item.title} da fila`}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white/65 hover:bg-red-500/20 hover:text-red-400 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <div
          role="button"
          tabIndex={0}
          aria-label={`Segure e arraste para reordenar ${item.title}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            dragControls.start(e);
          }}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 touch-none cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-4 h-4" />
        </div>
      </div>
    </Reorder.Item>
  );
}

interface AppleQueueModalProps {
  open: boolean;
  onClose: () => void;
  coverUrl: string;
  currentSlug: string;
  items: CatalogNavItem[];
  onReorder: (nextOrder: CatalogNavItem[]) => void;
  onDragCommit: () => void;
  onSelectItem: (item: CatalogNavItem, isCurrent: boolean) => void;
  onRemoveItem: (slug: string) => void;
  onReshuffle: () => void;
}

export default function AppleQueueModal({
  open,
  onClose,
  coverUrl,
  currentSlug,
  items,
  onReorder,
  onDragCommit,
  onSelectItem,
  onRemoveItem,
  onReshuffle,
}: AppleQueueModalProps) {
  const listScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="apple-queue-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Fila de reprodução"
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
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-black/75" />
          </div>

          {/* Handle + Cabeçalho estilo Apple Music */}
          <header className="relative z-10 pt-safe border-b border-white/10 backdrop-blur-md bg-black/20">
            <div className="px-5 sm:px-8 pt-4 pb-3.5 max-w-2xl mx-auto flex flex-col gap-3">
              <div className="w-10 h-1 rounded-full bg-white/35 mx-auto" aria-hidden="true" />

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                    FILA DE REPRODUÇÃO
                  </span>
                  <h2 className="font-sans text-[18px] sm:text-[20px] font-bold text-white leading-tight mt-0.5">
                    A Seguir ({items.length})
                  </h2>
                  <p className="font-sans text-[12px] text-white/65 mt-0.5">
                    Segure e arraste no ícone lateral para reordenar
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar fila"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </header>

          {/* Lista rolável da fila */}
          <div
            ref={listScrollRef}
            className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-4 sm:px-8 py-5"
          >
            <div className="max-w-2xl mx-auto pb-8">
              {items.length > 0 ? (
                <Reorder.Group
                  axis="y"
                  values={items}
                  onReorder={onReorder}
                  className="flex flex-col gap-2.5"
                >
                  {items.map((item, idx) => {
                    const isCurrent = item.slug === currentSlug;
                    return (
                      <QueueSheetRow
                        key={item.slug}
                        item={item}
                        index={idx}
                        isCurrent={isCurrent}
                        totalCount={items.length}
                        onSelect={() => onSelectItem(item, isCurrent)}
                        onRemove={() => onRemoveItem(item.slug)}
                        onDragCommit={onDragCommit}
                      />
                    );
                  })}
                </Reorder.Group>
              ) : (
                <div className="py-16 text-center text-[13.5px] text-white/75 flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center">
                    <ListMusic className="w-5 h-5 text-[#FF8A5B]" />
                  </div>
                  <span>Carregando louvores do catálogo...</span>
                </div>
              )}
            </div>
          </div>

          {/* Barra inferior compacta dentro da fila */}
          <footer className="relative z-10 px-5 sm:px-8 pt-3 pb-5 pb-safe bg-gradient-to-t from-black/75 via-black/45 to-transparent backdrop-blur-md border-t border-white/10">
            <div className="max-w-2xl mx-auto flex items-center gap-3">
              <button
                type="button"
                onClick={onReshuffle}
                className="flex-1 h-12 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[12.5px] tracking-wider uppercase font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                <span>Embaralhar nova ordem</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="h-12 px-5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/15 font-condensed text-[12.5px] tracking-wider uppercase font-bold transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
