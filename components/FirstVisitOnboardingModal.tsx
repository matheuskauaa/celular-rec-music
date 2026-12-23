'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Check, UserRound, X } from 'lucide-react';
import {
  hasCompletedOnboardingV2,
  markOnboardingV2Done,
  normalizeSingerKey,
  readPreferredSingers,
  savePreferredSingers,
  subscribeListeningChanges,
} from '@/lib/listening-store';
import { renameDeviceProfile, syncAccountSettings } from '@/lib/supabase-client';
import type { CatalogNavItem } from '@/lib/shuffle-queue';
import { CHURCH_LOGO_URL, getSizedImageUrl } from './WorshipUIHelpers';

interface SingerItem {
  key: string;
  name: string;
  count: number;
  imageUrl: string;
  latestTs: number;
}

interface FirstVisitOnboardingModalProps {
  catalogItems: CatalogNavItem[];
  disabled?: boolean;
  forceOpen?: boolean;
  onClose?: () => void;
  onComplete?: () => void;
}

function OnboardingModalContent({
  uniqueSingers,
  forceOpen,
  onSkip,
  onSaved,
}: {
  uniqueSingers: SingerItem[];
  forceOpen: boolean;
  onSkip: () => void;
  onSaved: () => void;
}) {
  const [nameInput, setNameInput] = useState<string>('');
  const [deselectedKeys, setDeselectedKeys] = useState<string[]>(() => {
    const savedPrefs = readPreferredSingers();
    if (!savedPrefs || savedPrefs.length === 0) return [];
    const allowed = new Set(savedPrefs);
    return uniqueSingers.map((s) => s.key).filter((k) => !allowed.has(k));
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (forceOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [forceOpen]);

  const deselectedSet = new Set(deselectedKeys);
  const selectedKeys = uniqueSingers
    .map((s) => s.key)
    .filter((k) => !deselectedSet.has(k));

  const toggleSinger = (key: string) => {
    setErrorMsg(null);
    setDeselectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!forceOpen && !cleanName) {
      setErrorMsg('Digite seu nome para continuar.');
      return;
    }
    if (forceOpen && selectedKeys.length === 0) {
      setErrorMsg('Selecione pelo menos um cantor para continuar.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      if (!forceOpen) {
        await renameDeviceProfile(cleanName);
        const existingPrefs = readPreferredSingers();
        if (
          uniqueSingers.length > 0 &&
          (!existingPrefs || existingPrefs.length === 0)
        ) {
          savePreferredSingers(uniqueSingers.map((s) => s.key));
        }
      } else {
        savePreferredSingers(selectedKeys);
        void syncAccountSettings({ preferredSingers: selectedKeys });
      }
      markOnboardingV2Done();
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-v2-title"
      className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] shadow-2xl p-5 sm:p-6 relative">
        {forceOpen && (
          <button
            type="button"
            onClick={onSkip}
            aria-label="Fechar"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="w-11 h-11 rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/30 dark:border-[#E85D24]/40 flex items-center justify-center mb-3.5">
          <UserRound className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
        </div>

        <h2
          id="onboarding-v2-title"
          className="font-display text-[23px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]"
        >
          {forceOpen ? 'Preferências de Cantores' : 'Como podemos te chamar?'}
        </h2>
        <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95] mt-1 leading-relaxed">
          {forceOpen
            ? 'Toque nas fotos para escolher os cantores que aparecerão na rádio, reprodução automática e filas.'
            : 'Digite seu nome para personalizar seu perfil neste dispositivo. Depois você pode ajustar seus cantores favoritos nas configurações da sua conta.'}
        </p>

        <form onSubmit={(e) => void handleSave(e)} className="mt-4 flex flex-col gap-4">
          {!forceOpen && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="onboarding-name-input"
                className="font-condensed text-[11px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95]"
              >
                Seu nome
              </label>
              <input
                id="onboarding-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Digite seu nome"
                maxLength={60}
                required
                autoComplete="off"
                autoFocus
                className="w-full h-11 px-3.5 rounded-2xl bg-surface-container-low dark:bg-[#12100E] border border-outline/70 dark:border-[#2C2622] focus:border-secondary dark:focus:border-[#E85D24] text-[14px] font-medium text-on-surface dark:text-[#F5F1ED] placeholder:text-on-surface-variant/60 dark:placeholder:text-[#A69D95]/50 focus:outline-none"
              />
            </div>
          )}

          {forceOpen && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95]">
                  Cantores preferidos ({selectedKeys.length}/{uniqueSingers.length})
                </span>
                {deselectedKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setDeselectedKeys([]);
                    }}
                    className="font-sans text-[11.5px] font-semibold text-secondary dark:text-[#E85D24] hover:underline cursor-pointer"
                  >
                    Selecionar todos
                  </button>
                )}
              </div>

              {/* 3-column Apple-style rounded photo grid */}
              <div className="grid grid-cols-3 gap-2.5">
                {uniqueSingers.map((singer) => {
                  const isSelected = !deselectedSet.has(singer.key);
                  const thumbUrl = singer.imageUrl
                    ? getSizedImageUrl(singer.imageUrl, 'thumb')
                    : CHURCH_LOGO_URL;

                  return (
                    <button
                      key={singer.key}
                      type="button"
                      onClick={() => toggleSinger(singer.key)}
                      aria-pressed={isSelected}
                      className="group flex flex-col items-center gap-1.5 text-center cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`relative w-full aspect-square rounded-2xl overflow-hidden bg-[#191614] transition-all duration-200 ${
                          isSelected
                            ? 'ring-2 ring-secondary dark:ring-[#E85D24] scale-[1]'
                            : 'opacity-45 grayscale scale-[0.95] ring-1 ring-outline/40 dark:ring-white/10'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={thumbUrl}
                          alt={singer.name}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            if (e.currentTarget.src !== CHURCH_LOGO_URL) {
                              e.currentTarget.src = CHURCH_LOGO_URL;
                            }
                          }}
                          className="w-full h-full object-cover object-top"
                        />

                        <span
                          className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-sm transition-colors ${
                            isSelected
                              ? 'bg-secondary dark:bg-[#E85D24] text-white'
                              : 'bg-black/45 text-white/70 border border-white/30'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        </span>
                      </div>

                      <span
                        className={`font-sans text-[11px] leading-tight line-clamp-2 font-semibold ${
                          isSelected
                            ? 'text-on-surface dark:text-[#F5F1ED]'
                            : 'text-on-surface-variant/65 dark:text-[#A69D95]/65 line-through'
                        }`}
                      >
                        {singer.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="font-sans text-[12px] font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving || (!forceOpen && !nameInput.trim())}
              className="flex-1 h-11 rounded-2xl bg-secondary dark:bg-[#D94E18] text-white font-sans text-[13.5px] font-bold hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
            >
              {saving
                ? 'Salvando...'
                : forceOpen
                  ? 'Salvar preferências'
                  : 'Entrar'}
            </button>
            {forceOpen && (
              <button
                type="button"
                onClick={onSkip}
                className="h-11 px-4 rounded-2xl bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] font-sans text-[13px] font-semibold hover:text-on-surface dark:hover:text-[#F5F1ED] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function FirstVisitOnboardingModal({
  catalogItems,
  disabled = false,
  forceOpen = false,
  onClose,
  onComplete,
}: FirstVisitOnboardingModalProps) {
  const completed = useSyncExternalStore(
    subscribeListeningChanges,
    hasCompletedOnboardingV2,
    () => true
  );

  const uniqueSingers = useMemo<SingerItem[]>(() => {
    const map = new Map<string, SingerItem>();
    for (const item of catalogItems) {
      const name = (item.singer || '').trim();
      const key = normalizeSingerKey(name);
      if (!name || !key) continue;
      const itemTs =
        typeof item.sortTs === 'number' && Number.isFinite(item.sortTs)
          ? item.sortTs
          : Date.parse(item.recordedIsoDate || item.recordedDate || '') || 0;
      const img = (item.imageUrl || '').trim();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (img && (!existing.imageUrl || itemTs >= existing.latestTs)) {
          existing.imageUrl = img;
          existing.latestTs = itemTs;
        }
      } else {
        map.set(key, { key, name, count: 1, imageUrl: img, latestTs: itemTs });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [catalogItems]);

  const [dismissed, setDismissed] = useState(false);

  const shouldOpen =
    !disabled &&
    (forceOpen ? uniqueSingers.length > 0 : !completed && !dismissed);

  if (!shouldOpen) return null;

  return (
    <OnboardingModalContent
      key={forceOpen ? 'manual-open' : 'first-visit'}
      uniqueSingers={uniqueSingers}
      forceOpen={forceOpen}
      onSkip={() => {
        if (!forceOpen) return;
        onClose?.();
        onComplete?.();
      }}
      onSaved={() => {
        setDismissed(true);
        onClose?.();
        onComplete?.();
      }}
    />
  );
}
