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
  Heart,
  Clock,
  Repeat,
  Sun,
  Moon,
  Smartphone,
  Tv,
  Laptop,
  Disc3,
  ChevronRight,
  Trash2,
  Pencil,
  Check,
  X,
  UserRound,
} from 'lucide-react';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  formatTime,
} from '@/lib/worship-data';
import {
  readLocalContinueListening,
  readLocalListenStats,
  subscribeListeningChanges,
  formatListeningDuration,
  normalizeListeningPosition,
  hasCompletedAccountNamePrompt,
  markAccountNamePromptDone,
} from '@/lib/listening-store';
import {
  useSupabaseAccount,
  toggleCloudFavorite,
  renameDeviceProfile,
} from '@/lib/supabase-client';
import { useGlobalPlayer } from './GlobalPlayerProvider';

const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';
const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

interface AccountProfileShellProps {
  sessions: WorshipSession[];
}

export default function AccountProfileShell({
  sessions,
}: AccountProfileShellProps) {
  const {
    deviceId,
    deviceName,
    profile,
    favorites,
    progress,
    refresh,
  } = useSupabaseAccount();
  const { playSession } = useGlobalPlayer();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [firstNameInput, setFirstNameInput] = useState('');
  const [savingFirstName, setSavingFirstName] = useState(false);
  const [nameModalDismissed, setNameModalDismissed] = useState(false);

  const namePromptCompleted = useSyncExternalStore(
    subscribeListeningChanges,
    hasCompletedAccountNamePrompt,
    () => true
  );
  const showFirstVisitNameModal = !namePromptCompleted && !nameModalDismissed;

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

  const handleToggleTheme = () => {
    const next: PlayerThemeMode = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new Event(GLOBAL_THEME_CHANGE_EVENT));
    } catch {
      // Ignore
    }
  };

  const sessionMap = useMemo(
    () => new Map(sessions.map((s) => [s.slug, s])),
    [sessions]
  );

  const localContinueRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalContinueListening()),
    () => '[]'
  );

  const localStatsRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalListenStats()),
    () => '{"totalListenSeconds":0,"totalPlays":0}'
  );

  const localContinue = useMemo(() => {
    try {
      return JSON.parse(localContinueRaw) as ReturnType<
        typeof readLocalContinueListening
      >;
    } catch {
      return [];
    }
  }, [localContinueRaw]);

  const localStats = useMemo(() => {
    try {
      return JSON.parse(localStatsRaw) as ReturnType<
        typeof readLocalListenStats
      >;
    } catch {
      return { totalListenSeconds: 0, totalPlays: 0 };
    }
  }, [localStatsRaw]);

  const continueItems = useMemo(() => {
    const map = new Map<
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

    for (const item of localContinue) {
      map.set(item.slug, {
        slug: item.slug,
        title: item.title,
        singer: item.singer,
        imageUrl: item.imageUrl,
        positionSec: item.positionSec,
        durationSec: item.durationSec,
        updatedAt: item.updatedAt,
      });
    }

    for (const row of progress) {
      const cat = sessionMap.get(row.slug);
      map.set(row.slug, {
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

    return Array.from(map.values())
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
  }, [localContinue, progress, sessionMap]);

  const mostRepeatedItems = useMemo(() => {
    const map = new Map<
      string,
      {
        slug: string;
        title: string;
        singer: string;
        imageUrl?: string;
        playCount: number;
        listenSeconds: number;
        positionSec: number;
      }
    >();

    for (const item of localContinue) {
      map.set(item.slug, {
        slug: item.slug,
        title: item.title,
        singer: item.singer,
        imageUrl: item.imageUrl,
        playCount: item.playCount || 1,
        listenSeconds: item.listenSeconds || 0,
        positionSec: item.positionSec || 0,
      });
    }

    for (const row of progress) {
      const cat = sessionMap.get(row.slug);
      map.set(row.slug, {
        slug: row.slug,
        title: row.title || cat?.titleParts.join(' + ') || row.slug,
        singer: row.singer || cat?.ministry?.name || 'Ministério',
        imageUrl: row.image_url || cat?.ministry?.imageUrl,
        playCount: Math.max(1, Number(row.play_count || 1)),
        listenSeconds: Number(row.listen_seconds || 0),
        positionSec: Number(row.position_sec || 0),
      });
    }

    return Array.from(map.values())
      .sort((a, b) => {
        if (b.playCount !== a.playCount) return b.playCount - a.playCount;
        return b.listenSeconds - a.listenSeconds;
      })
      .slice(0, 8);
  }, [localContinue, progress, sessionMap]);

  const totalListenSeconds = Math.max(
    profile?.total_listen_seconds || 0,
    localStats.totalListenSeconds
  );
  const totalPlays = Math.max(profile?.total_plays || 0, localStats.totalPlays);

  const displayName = profile?.device_name || deviceName || 'Meu Dispositivo';
  const deviceType = profile?.device_type || 'Dispositivo';

  const handleSaveName = async () => {
    if (!nameInput.trim()) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    await renameDeviceProfile(nameInput.trim());
    markAccountNamePromptDone();
    await refresh();
    setSavingName(false);
    setEditingName(false);
  };

  const handleSaveFirstVisitName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = firstNameInput.trim();
    if (!clean) return;
    setSavingFirstName(true);
    await renameDeviceProfile(clean);
    markAccountNamePromptDone();
    setNameModalDismissed(true);
    await refresh();
    setSavingFirstName(false);
  };

  const handleDismissFirstVisitName = () => {
    markAccountNamePromptDone();
    setNameModalDismissed(true);
  };

  const handleRemoveFavorite = async (slug: string) => {
    const cat = sessionMap.get(slug);
    const fakeSession: WorshipSession = cat || {
      id: `session-${slug}`,
      slug,
      badgeLabel: '',
      titleParts: [slug],
      recordedDate: '',
      recordedRelative: '',
      audioSrc: '',
      defaultDurationSec: 0,
      waveformPeaks: [],
      tracks: [],
      ministry: { kicker: '', name: '', role: '', imageUrl: '', bio: '' },
      styleCategory: { kicker: '', name: '', subtitle: '', imageUrl: '', description: '' },
      videoBroadcast: {
        title: '',
        subtitle: '',
        badge: '',
        ctaText: '',
        timestampLabel: '',
        thumbnailUrl: '',
        notes: '',
      },
    };
    await toggleCloudFavorite(deviceId, fakeSession, true);
    await refresh();
  };

  const DeviceIcon = /tv/i.test(deviceType)
    ? Tv
    : /mac|windows|linux/i.test(deviceType)
      ? Laptop
      : Smartphone;

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-40 pt-safe bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/50 dark:border-[#2A2420]">
        <div className="h-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-full bg-white ring-1 ring-outline/60 dark:ring-white/20 p-0.5 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={CHURCH_LOGO_URL}
                alt="REC Music"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <span className="font-display text-[20px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]">
              <span className="text-secondary dark:text-[#E85D24]">REC</span> Music
            </span>
          </Link>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            className="h-10 px-3.5 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-[12px] font-semibold flex items-center gap-2 hover:bg-surface-container dark:hover:bg-[#221D1A] transition-colors cursor-pointer"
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
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 pb-40 flex flex-col gap-7">
        {/* Cabeçalho do Perfil do Dispositivo (Sem Login Google) */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/30 dark:border-[#E85D24]/40 flex items-center justify-center shrink-0">
              <DeviceIcon className="w-7 h-7 text-secondary dark:text-[#E85D24]" />
            </div>

            <div className="min-w-0 flex-1">
              <span className="font-condensed text-[11px] uppercase tracking-[0.15em] font-bold text-secondary dark:text-[#E85D24]">
                SEU PERFIL NESTE DISPOSITIVO
              </span>

              {editingName ? (
                <div className="mt-1 flex items-center gap-2 max-w-sm">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ex.: Celular do Matheus"
                    className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-[#191614] border border-secondary dark:border-[#E85D24] text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveName()}
                    disabled={savingName}
                    aria-label="Salvar nome"
                    className="w-9 h-9 rounded-xl bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    aria-label="Cancelar"
                    className="w-9 h-9 rounded-xl bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-0.5">
                  <h1 className="font-display text-[26px] sm:text-[30px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] truncate">
                    {displayName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(displayName);
                      setEditingName(true);
                    }}
                    aria-label="Personalizar nome do dispositivo"
                    title="Personalizar nome"
                    className="w-8 h-8 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/50 dark:border-[#2C2622] text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RETÂNGULO MINIMALISTA DE ESTATÍSTICAS */}
        <section
          aria-label="Estatísticas de reprodução"
          className="rounded-2xl bg-white dark:bg-[#161412] border border-outline/60 dark:border-[#2A2420] shadow-xs overflow-hidden"
        >
          <div className="grid grid-cols-3 divide-x divide-outline/50 dark:divide-[#2A2420]">
            <div className="px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-1">
              <span className="font-condensed text-[10.5px] sm:text-[11px] uppercase tracking-widest text-on-surface-variant dark:text-[#A69D95] font-bold">
                Tempo Ouvindo
              </span>
              <span className="font-display text-[24px] sm:text-[30px] leading-none text-on-surface dark:text-[#F5F1ED] tabular-nums">
                {formatListeningDuration(totalListenSeconds)}
              </span>
            </div>

            <div className="px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-1">
              <span className="font-condensed text-[10.5px] sm:text-[11px] uppercase tracking-widest text-on-surface-variant dark:text-[#A69D95] font-bold">
                Louvores Ouvidos
              </span>
              <span className="font-display text-[24px] sm:text-[30px] leading-none text-secondary dark:text-[#E85D24] tabular-nums">
                {totalPlays}
              </span>
            </div>

            <div className="px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-1">
              <span className="font-condensed text-[10.5px] sm:text-[11px] uppercase tracking-widest text-on-surface-variant dark:text-[#A69D95] font-bold">
                Favoritos
              </span>
              <span className="font-display text-[24px] sm:text-[30px] leading-none text-on-surface dark:text-[#F5F1ED] tabular-nums">
                {favorites.length}
              </span>
            </div>
          </div>
        </section>

        {/* CONTINUE OUVINDO */}
        <section className="flex flex-col gap-3.5">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-[22px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]">
                Continue Ouvindo
              </h2>
              <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
                Retome exatamente do minuto em que você parou (últimos 3 em andamento)
              </p>
            </div>
          </div>

          {continueItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-6 text-center text-[13px] text-on-surface-variant dark:text-[#A69D95]">
              Nenhum louvor em andamento ainda. Dê play em qualquer ministração para salvar seu minuto.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {continueItems.slice(0, 3).map((item) => {
                const norm = normalizeListeningPosition(
                  item.positionSec,
                  item.durationSec
                );
                const pct = Math.max(4, norm.percent);
                const resumeHref = `/p/${item.slug}?t=${Math.floor(
                  norm.positionSec
                )}&autoplay=1&queue=fresh`;
                const matchedSession = sessionMap.get(item.slug);
                return (
                  <Link
                    key={`cont-${item.slug}`}
                    href={resumeHref}
                    onClick={() => {
                      if (matchedSession) {
                        playSession(matchedSession, {
                          startSec: Math.floor(norm.positionSec),
                          autoplay: true,
                          freshQueue: true,
                        });
                      }
                    }}
                    className="group rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-3.5 flex items-center gap-3.5 hover:border-secondary dark:hover:border-[#E85D24] transition-colors"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#191614] shrink-0 relative">
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Disc3 className="w-6 h-6 text-[#E85D24]" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play className="w-5 h-5 fill-white text-white" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <div className="font-sans text-[14px] font-bold text-on-surface dark:text-[#F5F1ED] truncate group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors">
                        {item.title}
                      </div>
                      <div className="font-sans text-[11.5px] text-on-surface-variant dark:text-[#A69D95] truncate">
                        {item.singer} · Parou em{' '}
                        <strong className="text-secondary dark:text-[#E85D24] tabular-nums">
                          {formatTime(norm.positionSec)}
                        </strong>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-surface-container dark:bg-[#2A2420] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-secondary dark:bg-[#E85D24]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-on-surface-variant dark:text-[#A69D95] shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* MAIS OUVIDOS / REPETIDOS */}
        <section className="flex flex-col gap-3.5">
          <div>
            <h2 className="font-display text-[22px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
              <Repeat className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
              <span>Mais Ouvidos e Repetidos</span>
            </h2>
            <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
              Os louvores que você mais revisitou neste aparelho
            </p>
          </div>

          {mostRepeatedItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-6 text-center text-[13px] text-on-surface-variant dark:text-[#A69D95]">
              Seu ranking pessoal aparecerá aqui conforme você ouvir os louvores.
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
              {mostRepeatedItems.map((item, idx) => {
                const matchedSession = sessionMap.get(item.slug);
                return (
                  <Link
                    key={`rep-${item.slug}`}
                    href={`/p/${item.slug}?autoplay=1&queue=fresh`}
                    onClick={() => {
                      if (matchedSession) {
                        playSession(matchedSession, {
                          autoplay: true,
                          freshQueue: true,
                        });
                      }
                    }}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors"
                  >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-condensed text-[13px] font-bold text-secondary dark:text-[#E85D24] w-5 text-center tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-sans text-[13.5px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">
                        {item.title}
                      </div>
                      <div className="font-sans text-[11.5px] text-on-surface-variant dark:text-[#A69D95] truncate">
                        {item.singer}
                        {item.listenSeconds > 0 &&
                          ` · ${formatListeningDuration(item.listenSeconds)} ouvidos`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-condensed text-[12px] font-bold uppercase tracking-wider text-on-surface-variant dark:text-[#A69D95] tabular-nums">
                      {item.playCount}x ouvido
                    </span>
                    <Play className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                  </div>
                </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* MÚSICAS FAVORITADAS */}
        <section className="flex flex-col gap-3.5">
          <div>
            <h2 className="font-display text-[22px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
              <Heart className="w-5 h-5 text-secondary dark:text-[#E85D24] fill-secondary dark:fill-[#E85D24]" />
              <span>Louvores Favoritados</span>
            </h2>
            <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
              Suas ministrações salvas neste dispositivo
            </p>
          </div>

          {favorites.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-6 text-center text-[13px] text-on-surface-variant dark:text-[#A69D95]">
              Você ainda não favoritou nenhum louvor. Toque no ícone de coração dentro de qualquer música.
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
              {favorites.map((fav) => {
                const cat = sessionMap.get(fav.slug);
                const title = fav.title || cat?.titleParts.join(' + ') || fav.slug;
                const singer = fav.singer || cat?.ministry?.name || 'Ministério';
                const img = fav.image_url || cat?.ministry?.imageUrl;

                return (
                  <div
                    key={`fav-${fav.slug}`}
                    className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-container-low/50 dark:hover:bg-[#221D1A] transition-colors"
                  >
                    <Link
                      href={`/p/${fav.slug}?autoplay=1&queue=fresh`}
                      onClick={() => {
                        if (cat) {
                          playSession(cat, { autoplay: true, freshQueue: true });
                        }
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#191614] shrink-0">
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={img}
                            alt={title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Clock className="w-4 h-4 text-[#E85D24]" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">
                          {title}
                        </div>
                        <div className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
                          {singer}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        href={`/p/${fav.slug}?autoplay=1&queue=fresh`}
                        onClick={() => {
                          if (cat) {
                            playSession(cat, { autoplay: true, freshQueue: true });
                          }
                        }}
                        aria-label={`Ouvir ${title}`}
                        className="w-9 h-9 rounded-full bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center hover:opacity-90"
                      >
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleRemoveFavorite(fav.slug)}
                        aria-label={`Remover ${title} dos favoritos`}
                        className="w-9 h-9 rounded-full bg-surface-container-low dark:bg-[#26201D] text-on-surface-variant dark:text-[#A69D95] hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {showFirstVisitNameModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="first-visit-name-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] shadow-2xl p-6 relative">
            <button
              type="button"
              onClick={handleDismissFirstVisitName}
              aria-label="Fechar"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/30 dark:border-[#E85D24]/40 flex items-center justify-center mb-4">
              <UserRound className="w-6 h-6 text-secondary dark:text-[#E85D24]" />
            </div>

            <h2
              id="first-visit-name-title"
              className="font-display text-[24px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]"
            >
              Como você se chama?
            </h2>
            <p className="font-sans text-[13.5px] text-on-surface-variant dark:text-[#A69D95] mt-1.5 leading-relaxed">
              Adicione seu nome para personalizar o seu perfil e manter seus louvores favoritados organizados.
            </p>

            <form
              onSubmit={(e) => void handleSaveFirstVisitName(e)}
              className="mt-5 flex flex-col gap-3"
            >
              <input
                type="text"
                value={firstNameInput}
                onChange={(e) => setFirstNameInput(e.target.value)}
                placeholder="Digite seu nome"
                maxLength={60}
                autoFocus
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low dark:bg-[#12100E] border border-outline/70 dark:border-[#2C2622] focus:border-secondary dark:focus:border-[#E85D24] text-[14.5px] font-medium text-on-surface dark:text-[#F5F1ED] placeholder:text-on-surface-variant/60 dark:placeholder:text-[#A69D95]/50 focus:outline-none"
              />

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingFirstName || !firstNameInput.trim()}
                  className="flex-1 h-11 rounded-xl bg-secondary dark:bg-[#D94E18] text-white font-sans text-[13.5px] font-bold hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {savingFirstName ? 'Salvando...' : 'Adicionar ao perfil'}
                </button>
                <button
                  type="button"
                  onClick={handleDismissFirstVisitName}
                  className="h-11 px-4 rounded-xl bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] font-sans text-[13px] font-semibold hover:text-on-surface dark:hover:text-[#F5F1ED] transition-colors cursor-pointer"
                >
                  Agora não
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
