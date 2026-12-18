'use client';

import { useState, useRef } from 'react';
import { X, ZoomIn, RotateCcw, Check, Move } from 'lucide-react';
import {
  CoverCropSetting,
  WorshipCoverCrops,
  getCoverCropStyle,
} from '@/lib/worship-data';

interface CoverCropEditorModalProps {
  open: boolean;
  imageUrl: string;
  singerName: string;
  titlePreview: string;
  initialCrops?: WorshipCoverCrops;
  onSave: (crops: WorshipCoverCrops) => void;
  onClose: () => void;
}

type CropSlot = 'hero' | 'card' | 'player';

const DEFAULT_CROP: CoverCropSetting = { x: 50, y: 18, zoom: 1 };

const SLOT_META: Record<
  CropSlot,
  { label: string; desc: string; aspectClass: string }
> = {
  hero: {
    label: 'Destaque Home',
    desc: 'Banner principal da Home (vertical 4:5)',
    aspectClass: 'aspect-[4/5] w-44',
  },
  card: {
    label: 'Card da Home',
    desc: 'Cartões das categorias na Home',
    aspectClass: 'aspect-[4/5] w-44',
  },
  player: {
    label: 'Player Principal',
    desc: 'Capa quadrada central do player',
    aspectClass: 'aspect-square w-48',
  },
};

export default function CoverCropEditorModal({
  open,
  imageUrl,
  singerName,
  titlePreview,
  initialCrops,
  onSave,
  onClose,
}: CoverCropEditorModalProps) {
  const [activeSlot, setActiveSlot] = useState<CropSlot>('player');
  const [syncAll, setSyncAll] = useState(false);
  const [crops, setCrops] = useState<Required<WorshipCoverCrops>>(() => ({
    hero: initialCrops?.hero || { ...DEFAULT_CROP },
    card: initialCrops?.card || { ...DEFAULT_CROP },
    player: initialCrops?.player || { ...DEFAULT_CROP },
  }));

  const dragStartRef = useRef<{
    x: number;
    y: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!open || !imageUrl) return null;

  const currentCrop = crops[activeSlot];

  const updateCurrent = (patch: Partial<CoverCropSetting>) => {
    setCrops((prev) => {
      const updated = { ...prev[activeSlot], ...patch };
      if (syncAll) {
        return {
          hero: { ...updated },
          card: { ...updated },
          player: { ...updated },
        };
      }
      return {
        ...prev,
        [activeSlot]: updated,
      };
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor de corte e enquadramento da capa"
      onClick={onClose}
      className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl bg-[#16161B] border border-white/15 p-5 sm:p-6 text-white shadow-2xl flex flex-col gap-5 my-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
              Enquadramento da Capa
            </span>
            <h2 className="font-sans text-[18px] font-bold text-white leading-tight mt-0.5">
              Ajustar Zoom e Posição nos 3 Formatos
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Visualizações Simultâneas (Clique em qualquer uma para ajustar) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end bg-[#0E0E12] rounded-2xl border border-white/10 p-4">
          {(['hero', 'card', 'player'] as CropSlot[]).map((slot) => {
            const meta = SLOT_META[slot];
            const isSelected = activeSlot === slot;
            const c = crops[slot];
            return (
              <div key={slot} className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`font-sans text-[11.5px] font-bold px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E85D24] text-white'
                      : 'bg-white/10 text-white/70 hover:text-white'
                  }`}
                >
                  {meta.label}
                </button>

                <div
                  onPointerDown={(e) => {
                    setActiveSlot(slot);
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragStartRef.current = {
                      x: e.clientX,
                      y: e.clientY,
                      origX: c.x,
                      origY: c.y,
                    };
                  }}
                  onPointerMove={(e) => {
                    const d = dragStartRef.current;
                    if (!d || activeSlot !== slot) return;
                    const dx = (d.x - e.clientX) * 0.45;
                    const dy = (d.y - e.clientY) * 0.45;
                    updateCurrent({
                      x: Math.max(0, Math.min(100, Math.round(d.origX + dx))),
                      y: Math.max(0, Math.min(100, Math.round(d.origY + dy))),
                    });
                  }}
                  onPointerUp={() => {
                    dragStartRef.current = null;
                  }}
                  onPointerCancel={() => {
                    dragStartRef.current = null;
                  }}
                  className={`relative ${meta.aspectClass} max-w-full rounded-2xl overflow-hidden bg-[#191614] cursor-grab active:cursor-grabbing select-none touch-none transition-all ${
                    isSelected
                      ? 'ring-2 ring-[#E85D24] shadow-[0_0_24px_rgba(232,93,36,0.35)]'
                      : 'ring-1 ring-white/15 opacity-80 hover:opacity-100'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={singerName}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={getCoverCropStyle(c)}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                  {slot !== 'player' && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none flex flex-col justify-end p-2.5">
                      <span className="text-[9px] font-bold uppercase text-[#FF8A5B] truncate">
                        {singerName || 'Cantor'}
                      </span>
                      <span className="text-[11px] font-bold uppercase text-white truncate">
                        {titlePreview || 'LOUVOR'}
                      </span>
                    </div>
                  )}
                </div>

                <span className="text-[10.5px] text-white/45 text-center">
                  {c.zoom.toFixed(2)}x · {Math.round(c.x)}% / {Math.round(c.y)}%
                </span>
              </div>
            );
          })}
        </div>

        {/* Controles Finos do Slot Selecionado */}
        <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-white/85 flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-[#8CA6FF]" />
              <span>
                Editando: <strong className="text-[#FF8A5B]">{SLOT_META[activeSlot].label}</strong> —{' '}
                {SLOT_META[activeSlot].desc}
              </span>
            </span>

            <label className="inline-flex items-center gap-2 text-[11.5px] text-white/75 cursor-pointer">
              <input
                type="checkbox"
                checked={syncAll}
                onChange={(e) => setSyncAll(e.target.checked)}
                className="w-4 h-4 accent-[#E85D24]"
              />
              <span>Aplicar igual nos 3</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-white/60 mb-1">
                <span className="flex items-center gap-1">
                  <ZoomIn className="w-3 h-3" /> Zoom
                </span>
                <span className="tabular-nums font-mono">{currentCrop.zoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={currentCrop.zoom}
                onChange={(e) => updateCurrent({ zoom: Number(e.target.value) })}
                className="w-full accent-[#E85D24] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-white/60 mb-1">
                <span>Horizontal (X)</span>
                <span className="tabular-nums font-mono">{Math.round(currentCrop.x)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={currentCrop.x}
                onChange={(e) => updateCurrent({ x: Number(e.target.value) })}
                className="w-full accent-[#6487FF] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-white/60 mb-1">
                <span>Vertical (Y)</span>
                <span className="tabular-nums font-mono">{Math.round(currentCrop.y)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={currentCrop.y}
                onChange={(e) => updateCurrent({ y: Number(e.target.value) })}
                className="w-full accent-[#6487FF] cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              setCrops({
                hero: { ...DEFAULT_CROP },
                card: { ...DEFAULT_CROP },
                player: { ...DEFAULT_CROP },
              })
            }
            className="h-10 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-white/80 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSave(crops);
              onClose();
            }}
            className="h-11 px-6 rounded-full bg-white text-[#111115] font-sans text-[13px] font-bold inline-flex items-center gap-1.5 shadow-lg hover:bg-white/95 cursor-pointer"
          >
            <Check className="w-4 h-4 text-[#E85D24]" strokeWidth={2.6} />
            <span>Salvar Enquadramento</span>
          </button>
        </div>
      </div>
    </div>
  );
}
