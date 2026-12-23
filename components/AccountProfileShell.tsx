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
  Smartphone,
  Tv,
  Laptop,
  Disc3,
  ChevronRight,
  Trash2,
  Pencil,
  Check,
  X,
  SlidersHorizontal,
  Download,
  Gauge,
  Settings,
  Phone,
  LogOut,
  ArrowLeft,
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
  markAccountNamePromptDone,
  resetLocalProfileAndPreferences,
} from '@/lib/listening-store';
import {
  PerformancePref,
  detectDevicePerfMode,
  readPerformancePref,
  savePerformancePref,
  subscribePerformanceChange,
} from '@/lib/performance-mode';
import {
  useSupabaseAccount,
  toggleCloudFavorite,
  renameDeviceProfile,
  loginWithWhatsappAccount,
  logoutWhatsappAccount,
  syncAccountSettings,
} from '@/lib/supabase-client';
import {
  formatPhoneDisplay,
  formatPhoneInputMask,
  isValidPhoneDigits,
  normalizePhoneDigits,
} from '@/lib/whatsapp-account-utils';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import {
  AppTopHeader,
  WorshipTitleText,
  useLongPressWorship,
} from './WorshipUIHelpers';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

interface ContinueItem {
  slug: string;
  title: string;
  singer: string;
  imageUrl?: string;
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

interface RepeatedItem {
  slug: string;
  title: string;
  singer: string;
  imageUrl?: string;
  playCount: number;
  listenSeconds: number;
  positionSec: number;
}

function AccountContinueCard({
  item,
  matchedSession,
  onPlay,
  onOpenContextMenu,
}: {
  item: ContinueItem;
  matchedSession?: WorshipSession;
  onPlay: (session: WorshipSession, startSec: number) => void;
  onOpenContextMenu: (session: WorshipSession) => void;
}) {
  const norm = normalizeListeningPosition(item.positionSec, item.durationSec);
  const pct = Math.max(4, norm.percent);
  const resumeHref = `/p/${item.slug}?t=${Math.floor(norm.positionSec)}&autoplay=1&queue=fresh`;
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    matchedSession,
    onOpenContextMenu
  );

  return (
    <Link
      href={resumeHref}
      {...longPressBind}
      onClick={(e) => {
        if (consumeTriggeredClick(e)) return;
        if (matchedSession) {
          onPlay(matchedSession, Math.floor(norm.positionSec));
        }
      }}
      className="group rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-3.5 flex items-center gap-3.5 hover:border-secondary dark:hover:border-[#E85D24] transition-colors select-none"
    >
      <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#191614] shrink-0 relative">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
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
          <WorshipTitleText title={item.title} />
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
}

function AccountRepeatedRow({
  item,
  index,
  matchedSession,
  onPlay,
  onOpenContextMenu,
}: {
  item: RepeatedItem;
  index: number;
  matchedSession?: WorshipSession;
  onPlay: (session: WorshipSession) => void;
  onOpenContextMenu: (session: WorshipSession) => void;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    matchedSession,
    onOpenContextMenu
  );

  return (
    <Link
      href={`/p/${item.slug}?autoplay=1&queue=fresh`}
      {...longPressBind}
      onClick={(e) => {
        if (consumeTriggeredClick(e)) return;
        if (matchedSession) {
          onPlay(matchedSession);
        }
      }}
      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors select-none"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-condensed text-[13px] font-bold text-secondary dark:text-[#E85D24] w-5 text-center tabular-nums shrink-0">
          {index + 1}
        </span>
        <div className="min-w-0">
          <div className="font-sans text-[13.5px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">
            <WorshipTitleText title={item.title} />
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
}

function AccountFavoriteRow({
  slug,
  title,
  singer,
  imageUrl,
  matchedSession,
  onPlay,
  onRemove,
  onOpenContextMenu,
}: {
  slug: string;
  title: string;
  singer: string;
  imageUrl?: string;
  matchedSession?: WorshipSession;
  onPlay: (session: WorshipSession) => void;
  onRemove: (slug: string) => void;
  onOpenContextMenu: (session: WorshipSession) => void;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    matchedSession,
    onOpenContextMenu
  );

  return (
    <div
      {...longPressBind}
      className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-container-low/50 dark:hover:bg-[#221D1A] transition-colors select-none"
    >
      <Link
        href={`/p/${slug}?autoplay=1&queue=fresh`}
        onClick={(e) => {
          if (consumeTriggeredClick(e)) return;
          if (matchedSession) {
            onPlay(matchedSession);
          }
        }}
        className="flex items-center gap-3 min-w-0 flex-1"
      >
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#191614] shrink-0">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={title}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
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
            <WorshipTitleText title={title} />
          </div>
          <div className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
            {singer}
          </div>
        </div>
      </Link>

      <div className="flex items-center gap-1.5 shrink-0">
        <Link
          href={`/p/${slug}?autoplay=1&queue=fresh`}
          onClick={(e) => {
            if (consumeTriggeredClick(e)) return;
            if (matchedSession) {
              onPlay(matchedSession);
            }
          }}
          aria-label={`Ouvir ${title}`}
          className="w-9 h-9 rounded-full bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center hover:opacity-90"
        >
          <Play className="w-4 h-4 fill-white ml-0.5" />
        </Link>
        <button
          type="button"
          onClick={() => onRemove(slug)}
          aria-label={`Remover ${title} dos favoritos`}
          className="w-9 h-9 rounded-full bg-surface-container-low dark:bg-[#26201D] text-on-surface-variant dark:text-[#A69D95] hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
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
    userPhone,
    isWhatsappLoggedIn,
    profile,
    favorites,
    progress,
    refresh,
  } = useSupabaseAccount();
  const {
    playSession,
    primeSessionCache,
    openChurchModal,
    openPreferencesModal,
    openWorshipContextMenu,
  } = useGlobalPlayer();

  useEffect(() => {
    primeSessionCache(sessions);
  }, [primeSessionCache, sessions]);

  const isClientHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [loginPhoneInput, setLoginPhoneInput] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [welcomeBanner, setWelcomeBanner] = useState<string | null>(null);
  const [confirmDeleteProfile, setConfirmDeleteProfile] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const perfPref = useSyncExternalStore<PerformancePref>(
    subscribePerformanceChange,
    readPerformancePref,
    () => 'auto'
  );
  const detectedMode = useMemo(() => {
    if (typeof window === 'undefined') return 'ultra';
    return detectDevicePerfMode();
  }, []);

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
    void syncAccountSettings({ themeMode: next });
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

  const handleWhatsappLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizePhoneDigits(loginPhoneInput);
    if (!isValidPhoneDigits(digits)) {
      setLoginError('Digite um número de WhatsApp válido com DDD.');
      return;
    }
    setLoginSubmitting(true);
    setLoginError(null);
    const result = await loginWithWhatsappAccount(loginPhoneInput);
    setLoginSubmitting(false);
    if (!result.ok) {
      setLoginError(
        result.error || 'Não foi possível entrar com esse número agora.'
      );
      return;
    }
    setLoginPhoneInput('');
    setWelcomeBanner(
      result.isExisting
        ? 'Bem-vindo de volta! Suas configurações, favoritos e histórico foram carregados.'
        : 'Conta criada com seu WhatsApp! A partir de agora tudo fica salvo neste número.'
    );
    await refresh();
  };

  const handleSwitchAccount = () => {
    setSettingsOpen(false);
    setWelcomeBanner(null);
    setLoginError(null);
    setLoginPhoneInput('');
    logoutWhatsappAccount();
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

  const formattedAccountPhone = formatPhoneDisplay(userPhone);
  const canSubmitPhone = isValidPhoneDigits(
    normalizePhoneDigits(loginPhoneInput)
  );

  // Tela obrigatória de login por WhatsApp antes de abrir o perfil
  if (!isClientHydrated) {
    return (
      <div
        className={`${
          isDark ? 'dark' : ''
        } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
      >
        <AppTopHeader
          variant="surface"
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenChurchModal={openChurchModal}
          subtitle="Igreja Reviver Em Cristo"
        />
        <main className="flex-1 flex items-center justify-center px-4 pb-36">
          <div className="w-8 h-8 rounded-full border-2 border-secondary/30 border-t-secondary dark:border-[#E85D24]/30 dark:border-t-[#E85D24] animate-spin" />
        </main>
      </div>
    );
  }

  if (!isWhatsappLoggedIn) {
    return (
      <div
        className={`${
          isDark ? 'dark' : ''
        } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
      >
        <AppTopHeader
          variant="surface"
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenChurchModal={openChurchModal}
          subtitle="Igreja Reviver Em Cristo"
        />

        <main className="flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-10 pb-40">
          <section
            aria-labelledby="whatsapp-login-title"
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161412] border border-outline/60 dark:border-[#2A2420] shadow-xl p-6 sm:p-7"
          >
            <div className="w-12 h-12 rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/30 dark:border-[#E85D24]/40 flex items-center justify-center mb-4">
              <Phone className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
            </div>

            <span className="font-condensed text-[11px] uppercase tracking-[0.15em] font-bold text-secondary dark:text-[#E85D24]">
              Acesso à sua Conta
            </span>
            <h1
              id="whatsapp-login-title"
              className="font-display text-[28px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] mt-1"
            >
              Entre com seu WhatsApp
            </h1>
            <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-1.5 leading-relaxed">
              Seu número identifica sua conta. Se você já entrou antes, suas configurações, favoritos e histórico serão carregados automaticamente.
            </p>

            <form
              onSubmit={(e) => void handleWhatsappLogin(e)}
              className="mt-5 flex flex-col gap-3.5"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="account-whatsapp-input"
                  className="font-condensed text-[11px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95]"
                >
                  Número do WhatsApp (com DDD)
                </label>
                <input
                  id="account-whatsapp-input"
                  type="tel"
                  inputMode="tel"
                  value={loginPhoneInput}
                  onChange={(e) => {
                    setLoginPhoneInput(formatPhoneInputMask(e.target.value));
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="(00) 00000-0000"
                  maxLength={19}
                  autoComplete="tel"
                  autoFocus
                  required
                  className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#100E0C] border border-outline/70 dark:border-[#2C2622] focus:border-secondary dark:focus:border-[#E85D24] text-[16px] font-semibold tracking-wide text-on-surface dark:text-[#F5F1ED] placeholder:text-on-surface-variant/55 dark:placeholder:text-[#A69D95]/45 focus:outline-none tabular-nums"
                />
              </div>

              {loginError && (
                <p
                  role="alert"
                  className="font-sans text-[12.5px] font-medium text-red-600 dark:text-red-400"
                >
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={loginSubmitting || !canSubmitPhone}
                className="w-full h-12 rounded-2xl bg-secondary dark:bg-[#D94E18] text-white font-sans text-[14px] font-bold hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer mt-1"
              >
                {loginSubmitting ? 'Carregando conta...' : 'Acessar meu perfil'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-outline/40 dark:border-[#2A2420] flex justify-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 font-sans text-[12.5px] font-semibold text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para o início</span>
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar não-fixa */}
      <AppTopHeader
        variant="surface"
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenChurchModal={openChurchModal}
        subtitle="Igreja Reviver Em Cristo"
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 pb-40 flex flex-col gap-7">
        {welcomeBanner && (
          <div className="rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/30 dark:border-[#E85D24]/40 px-4 py-3 flex items-center justify-between gap-3">
            <p className="font-sans text-[13px] font-medium text-on-surface dark:text-[#F5F1ED]">
              {welcomeBanner}
            </p>
            <button
              type="button"
              onClick={() => setWelcomeBanner(null)}
              aria-label="Fechar aviso"
              className="w-7 h-7 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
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

          <button
            type="button"
            onClick={() => {
              setConfirmDeleteProfile(false);
              setSettingsOpen(true);
            }}
            aria-label="Abrir configurações"
            className="h-10 px-4 rounded-full bg-white dark:bg-[#191614] border border-outline/70 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24] text-on-surface dark:text-[#F5F1ED] text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            <Settings className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
            <span>Configurações</span>
          </button>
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

        {/* IDENTIDADE WHATSAPP DA CONTA */}
        <section
          aria-label="Conta WhatsApp"
          className="rounded-2xl bg-white dark:bg-[#161412] border border-outline/60 dark:border-[#2A2420] px-4 sm:px-5 py-4 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/25 dark:border-[#E85D24]/35 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
              </div>
              <div className="min-w-0">
                <span className="font-condensed text-[10.5px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95] block">
                  Login via WhatsApp
                </span>
                <p className="font-sans text-[14.5px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate tabular-nums">
                  {formattedAccountPhone}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSwitchAccount}
              className="h-9 px-3.5 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/50 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24] text-[12.5px] font-semibold text-on-surface dark:text-[#F5F1ED] inline-flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-center shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar número</span>
            </button>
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
              {continueItems.slice(0, 3).map((item) => (
                <AccountContinueCard
                  key={`cont-${item.slug}`}
                  item={item}
                  matchedSession={sessionMap.get(item.slug)}
                  onPlay={(sess, startSec) =>
                    playSession(sess, {
                      startSec,
                      autoplay: true,
                      freshQueue: true,
                    })
                  }
                  onOpenContextMenu={openWorshipContextMenu}
                />
              ))}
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
              {mostRepeatedItems.map((item, idx) => (
                <AccountRepeatedRow
                  key={`rep-${item.slug}`}
                  item={item}
                  index={idx}
                  matchedSession={sessionMap.get(item.slug)}
                  onPlay={(sess) =>
                    playSession(sess, { autoplay: true, freshQueue: true })
                  }
                  onOpenContextMenu={openWorshipContextMenu}
                />
              ))}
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
                  <AccountFavoriteRow
                    key={`fav-${fav.slug}`}
                    slug={fav.slug}
                    title={title}
                    singer={singer}
                    imageUrl={img}
                    matchedSession={cat}
                    onPlay={(sess) =>
                      playSession(sess, { autoplay: true, freshQueue: true })
                    }
                    onRemove={(slug) => void handleRemoveFavorite(slug)}
                    onOpenContextMenu={openWorshipContextMenu}
                  />
                );
              })}
            </div>
          )}
        </section>

      </main>

      {/* POPUP MODAL: CONFIGURAÇÕES */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-settings-title"
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] shadow-2xl overflow-hidden"
          >
            <div className="p-5 pb-4 flex items-start justify-between gap-3 border-b border-outline/40 dark:border-[#2C2622]">
              <div>
                <h2
                  id="account-settings-title"
                  className="font-display text-[23px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]"
                >
                  Configurações
                </h2>
                <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                  Personalize cantores, desempenho e aplicativo neste aparelho
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Fechar configurações"
                className="w-8 h-8 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
              {/* Preferências de cantores */}
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    <span>Preferências de cantores</span>
                  </p>
                  <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                    Escolha quem aparece na rádio e na reprodução automática
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    openPreferencesModal();
                  }}
                  className="h-9 px-3.5 rounded-xl bg-surface-container-low dark:bg-[#221D1A] border border-outline/60 dark:border-[#2C2622] text-[12px] font-semibold text-on-surface dark:text-[#F5F1ED] hover:border-secondary transition-colors cursor-pointer shrink-0"
                >
                  Editar
                </button>
              </div>

              {/* Modo de performance */}
              <div className="p-4 flex flex-col gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    <span>Performance</span>
                  </p>
                  <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                    Modo detectado neste aparelho:{' '}
                    <strong className="uppercase">{detectedMode}</strong>
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Automático' },
                      { id: 'lite', label: 'Lite' },
                      { id: 'ultra', label: 'Ultra' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        savePerformancePref(opt.id);
                        void syncAccountSettings({ perfMode: opt.id });
                      }}
                      className={`h-9 px-3 rounded-xl text-[12px] font-semibold border transition-colors cursor-pointer ${
                        perfPref === opt.id
                          ? 'bg-secondary dark:bg-[#D94E18] border-secondary dark:border-[#D94E18] text-white'
                          : 'bg-surface-container-low dark:bg-[#221D1A] border-outline/60 dark:border-[#2C2622] text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Baixar app Android */}
              <Link
                href="/baixar"
                onClick={() => setSettingsOpen(false)}
                className="p-4 flex items-center justify-between gap-3 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A]/70 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
                    <Download className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    <span>Instalar app Android (.apk)</span>
                  </p>
                  <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                    Passo a passo simples para instalar no celular
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-on-surface-variant dark:text-[#A69D95] shrink-0" />
              </Link>

              {/* Excluir perfil */}
              <div className="p-4 flex flex-col gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-[14px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
                    <Trash2 className="w-4 h-4" />
                    <span>Excluir perfil</span>
                  </p>
                  <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                    Remove seu nome, histórico, favoritos e preferências deste aparelho
                  </p>
                </div>

                {confirmDeleteProfile ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetLocalProfileAndPreferences();
                        window.location.href = '/';
                      }}
                      className="h-9 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[12px] font-bold cursor-pointer"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProfile(false)}
                      className="h-9 px-3 rounded-xl bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] text-[12px] font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProfile(true)}
                    className="h-9 px-3.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-600 dark:text-red-400 text-[12px] font-semibold cursor-pointer self-start"
                  >
                    Excluir perfil
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
