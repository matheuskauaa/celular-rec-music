'use client';

import {
  useState,
  useRef,
  useMemo,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Upload,
  Music,
  Play,
  Pause,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Clock,
  Image as ImageIcon,
  Video,
  Download,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  Code2,
  Smartphone,
  FileEdit,
  Sun,
  Moon,
  Calendar,
  Search,
  Pencil,
  FileJson,
  FolderSync,
  RotateCcw,
  Save,
  X,
  BarChart3,
  Zap,
  Users,
  Mic2,
  Layers,
  LayoutDashboard,
  LogOut,
  Eye,
  RefreshCw,
  CloudUpload,
} from 'lucide-react';
import {
  WorshipSession,
  WorshipBackupFile,
  MedleyTrack,
  PlayerThemeMode,
  WorshipRhythmLevel,
  RHYTHM_LEVEL_OPTIONS,
  STYLE_PRESETS,
  WORSHIP_SESSION,
  formatTime,
  formatBrandName,
  parseTimeToSec,
  slugify,
  toIsoDateString,
  formatPortugueseLongDate,
  computeRelativeDateLabel,
  resolveSessionRhythm,
  formatRhythmBadgeLabel,
  formatRhythmLevelLabel,
} from '@/lib/worship-data';
import {
  DEFAULT_WAVEFORM_PEAKS,
  extractAudioAnalysis,
  extractFastAudioDuration,
  fileToDataUrl,
} from '@/lib/waveform-client';
import { generateStandaloneWorshipHtml } from '@/lib/html-generator';
import WorshipPlayerShell from './WorshipPlayerShell';
import AdminCrmOverview, { CrmDashboardPayload } from './AdminCrmOverview';
import NewWorshipManager from './NewWorshipManager';

const emptySubscribe = () => () => {};
const DRAFT_CATALOG_KEY = 'rec-music-catalog-draft-v1';

function stripWaveformFromSessions(sessions: WorshipSession[]): WorshipSession[] {
  return sessions.map((session) => {
    const { waveformPeaks: _omitted, ...rest } = session;
    return rest;
  });
}

interface EditableTrack {
  id: string;
  title: string;
  artist: string;
  startTimeStr: string;
  endTimeStr: string;
  lyricsText: string;
}

type StudioTab = 'editor' | 'preview' | 'html';
type AdminWorkspace = 'crm' | 'users' | 'studio' | 'new-manager' | 'stats';

function createDefaultTracks(): EditableTrack[] {
  return [
    {
      id: `edit-${Date.now()}-1`,
      title: 'Tudo é Perda',
      artist: 'Ministério Zoe • Rafael Bicudo',
      startTimeStr: '00:00',
      endTimeStr: '02:30',
      lyricsText:
        '"Tudo é perda, comparado ao valor de conhecer a Ti, Jesus.\nE o meu coração queima outra vez no Teu Santo Altar..."',
    },
    {
      id: `edit-${Date.now()}-2`,
      title: 'É Ele',
      artist: 'Morada • Brunão Morada',
      startTimeStr: '02:31',
      endTimeStr: '05:00',
      lyricsText:
        '"É Ele quem acalma o mar, é Ele quem perdoa os meus pecados.\nDigno de glória e honra pelos séculos dos séculos..."',
    },
  ];
}

export default function PostBuilderStudio() {
  const router = useRouter();
  const previewAudioRef = useRef<HTMLAudioElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [workspace, setWorkspace] = useState<AdminWorkspace>('crm');
  const [activeTab, setActiveTab] = useState<StudioTab>('editor');
  const [crmData, setCrmData] = useState<CrmDashboardPayload | null>(null);
  const [crmLoading, setCrmLoading] = useState(true);

  // Unified Catalog & Backup Manager State
  const [catalogSessions, setCatalogSessions] = useState<WorshipSession[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    kind: 'idle' | 'saved-public' | 'export-needed' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });
  const [copiedBackupJson, setCopiedBackupJson] = useState(false);
  const [hasPendingGithubSync, setHasPendingGithubSync] = useState(false);
  const [isSyncingGithub, setIsSyncingGithub] = useState(false);
  const [githubSyncNotice, setGithubSyncNotice] = useState<{
    kind: 'success' | 'error' | 'needs-token';
    text: string;
  } | null>(null);

  // Audio state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioObjectUrl, setAudioObjectUrl] = useState<string>('');
  const [audioUrlInput, setAudioUrlInput] = useState<string>('');
  const [audioDurationSec, setAudioDurationSec] = useState<number>(0);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>(DEFAULT_WAVEFORM_PEAKS);
  const [isAnalyzingAudio, setIsAnalyzingAudio] = useState(false);

  // Mini audition player inside editor
  const [auditionPlaying, setAuditionPlaying] = useState(false);
  const [auditionTime, setAuditionTime] = useState(0);

  // Browser today midnight timestamp (null on SSR to keep hydration clean)
  const browserTodayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );
  const browserTodayIso = browserTodayMidnightTs
    ? toIsoDateString(new Date(browserTodayMidnightTs))
    : '';

  // Header & Post Metadata
  const [defaultTheme, setDefaultTheme] = useState<PlayerThemeMode>('light');
  const [previewTheme, setPreviewTheme] = useState<PlayerThemeMode>('light');
  const [headerKicker, setHeaderKicker] = useState('GRAVAÇÃO AO VIVO');
  const [headerBrand, setHeaderBrand] = useState('REC Music');
  const [badgeLabel, setBadgeLabel] = useState('Culto de Avivamento');
  const [titleText, setTitleText] = useState('TUDO É PERDA + É ELE + PORQUE ELE VIVE');
  const [recordedIsoDate, setRecordedIsoDate] = useState<string>('');
  const [customRecordedDate, setCustomRecordedDate] = useState<string>('');
  const [rhythmStart, setRhythmStart] = useState<WorshipRhythmLevel>('medio');
  const [rhythmEnd, setRhythmEnd] = useState<WorshipRhythmLevel>('medio');

  const activeIsoDate = recordedIsoDate || browserTodayIso;
  const effectiveRecordedDate =
    customRecordedDate ||
    (activeIsoDate ? formatPortugueseLongDate(activeIsoDate) : 'Hoje');

  const previewSlug = useMemo(
    () => editingSlug || slugify(titleText.replace(/\+/g, '-')) || 'nova-sessao',
    [editingSlug, titleText]
  );

  const computedRelativePreview = useMemo(() => {
    if (!activeIsoDate || browserTodayMidnightTs === null) {
      return 'Gravado hoje';
    }
    return (
      computeRelativeDateLabel(
        activeIsoDate,
        previewSlug,
        browserTodayMidnightTs
      ) || 'Gravado hoje'
    );
  }, [activeIsoDate, browserTodayMidnightTs, previewSlug]);

  // Tracks (Ordem do Medley)
  const [tracks, setTracks] = useState<EditableTrack[]>(createDefaultTracks);

  // Square Card 1: Ministração
  const [ministryKicker, setMinistryKicker] = useState('MINISTRAÇÃO');
  const [ministryName, setMinistryName] = useState('Sarah Oliveira');
  const [ministryRole, setMinistryRole] = useState('Voz & Teclado');
  const [ministryImageUrl, setMinistryImageUrl] = useState(
    WORSHIP_SESSION.ministry.imageUrl
  );
  const [ministryFile, setMinistryFile] = useState<File | null>(null);
  const [ministryPreviewUrl, setMinistryPreviewUrl] = useState<string>('');
  const [ministryBio, setMinistryBio] = useState(
    'Condução de louvor gravada ao vivo com ministração espontânea.'
  );

  // Square Card 2: Estilo & Raiz
  const [styleKicker, setStyleKicker] = useState('ESTILO & RAIZ');
  const [styleName, setStyleName] = useState('Contemporâneo');
  const [styleSubtitle, setStyleSubtitle] = useState('Adoração Congregacional');
  const [styleImageUrl, setStyleImageUrl] = useState(
    WORSHIP_SESSION.styleCategory.imageUrl
  );
  const [styleFile, setStyleFile] = useState<File | null>(null);
  const [stylePreviewUrl, setStylePreviewUrl] = useState<string>('');
  const [styleDescription, setStyleDescription] = useState(
    'Medley contínuo com transições ao vivo e participação da igreja.'
  );

  // Video Broadcast Card (16:9)
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [videoTitle, setVideoTitle] = useState('Culto em Vídeo');
  const [videoSubtitle, setVideoSubtitle] = useState('Disponível no canal oficial');
  const [videoBadge, setVideoBadge] = useState('TRANSMISSÃO AO VIVO');
  const [videoCtaText, setVideoCtaText] = useState(
    'Ir direto para o momento do louvor'
  );
  const [videoTimestampLabel, setVideoTimestampLabel] = useState('Início em 24:15');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoThumbUrl, setVideoThumbUrl] = useState(
    WORSHIP_SESSION.videoBroadcast.thumbnailUrl
  );
  const [videoThumbFile, setVideoThumbFile] = useState<File | null>(null);
  const [videoThumbPreviewUrl, setVideoThumbPreviewUrl] = useState<string>('');
  const [videoNotes, setVideoNotes] = useState(
    'Registro integral do momento de adoração exibido na transmissão oficial.'
  );

  // Publish & Export states
  const [embedAssetsInHtml, setEmbedAssetsInHtml] = useState(true);
  const [isSavingCatalog, setIsSavingCatalog] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [isExportingHtml, setIsExportingHtml] = useState(false);

  // Load unified catalog from /api/catalog/backup (and check localStorage draft)
  const fetchServerCatalog = useCallback(async (preferServer = false) => {
    setLoadingCatalog(true);
    try {
      const res = await fetch(
        preferServer ? '/api/catalog/backup?fresh=1' : '/api/catalog/backup',
        { cache: 'no-store' }
      );
      const data = res.ok
        ? ((await res.json()) as { sessions?: WorshipSession[] })
        : { sessions: [] };
      const serverSessions = Array.isArray(data.sessions) ? data.sessions : [];

      setCatalogSessions(serverSessions);
      if (preferServer) {
        try {
          localStorage.removeItem(DRAFT_CATALOG_KEY);
        } catch {
          // Ignore storage error
        }
        setSyncStatus({
          kind: 'idle',
          message: 'Catálogo recarregado diretamente do GitHub (louvores.json).',
        });
      }
    } catch {
      setSyncStatus({
        kind: 'error',
        message: 'Não foi possível consultar o catálogo do servidor.',
      });
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const fetchCrmData = useCallback(async () => {
    setCrmLoading(true);
    try {
      const res = await fetch('/api/admin/crm', { cache: 'no-store' });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as CrmDashboardPayload;
        setCrmData(data);
      }
    } finally {
      setCrmLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/crm', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CrmDashboardPayload | null) => {
        if (!active) return;
        if (data) setCrmData(data);
        setCrmLoading(false);
      })
      .catch(() => {
        if (active) setCrmLoading(false);
      });
    fetch('/api/catalog/backup?fresh=1', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { sessions: [] }))
      .then((data: { sessions?: WorshipSession[] }) => {
        if (!active) return;
        const serverSessions = Array.isArray(data.sessions) ? data.sessions : [];
        try {
          const rawDraft = localStorage.getItem(DRAFT_CATALOG_KEY);
          if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft) as WorshipBackupFile;
            if (
              parsedDraft &&
              Array.isArray(parsedDraft.sessions) &&
              parsedDraft.sessions.length > 0
            ) {
              setCatalogSessions(parsedDraft.sessions);
              setHasPendingGithubSync(true);
              setSyncStatus({
                kind: 'export-needed',
                message:
                  'Rascunho local carregado. Atualize no GitHub ou exporte o louvores.json quando finalizar.',
              });
              setLoadingCatalog(false);
              return;
            }
          }
        } catch {
          // Ignore malformed draft
        }
        setCatalogSessions(serverSessions);
        setLoadingCatalog(false);
      })
      .catch(() => {
        if (!active) return;
        setSyncStatus({
          kind: 'error',
          message: 'Não foi possível consultar o catálogo do servidor.',
        });
        setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      if (ministryPreviewUrl) URL.revokeObjectURL(ministryPreviewUrl);
      if (stylePreviewUrl) URL.revokeObjectURL(stylePreviewUrl);
      if (videoThumbPreviewUrl) URL.revokeObjectURL(videoThumbPreviewUrl);
    };
  }, [audioObjectUrl, ministryPreviewUrl, stylePreviewUrl, videoThumbPreviewUrl]);

  const effectiveAudioSrc = audioObjectUrl || audioUrlInput.trim();

  const applyDetectedDuration = useCallback((detectedSec: number) => {
    const clean = Math.round(detectedSec);
    if (!Number.isFinite(clean) || clean <= 0) return;

    setAudioDurationSec(clean);
    setTracks((prev) => {
      if (prev.length === 0) return prev;
      return prev.map((track, idx) => {
        const isLast = idx === prev.length - 1;
        const rawStart = parseTimeToSec(track.startTimeStr);
        const clampedStart = idx === 0 ? 0 : Math.min(rawStart, Math.max(0, clean - 1));
        const rawEnd = parseTimeToSec(track.endTimeStr);
        const clampedEnd = isLast ? clean : Math.min(Math.max(clampedStart, rawEnd), clean);
        return {
          ...track,
          startTimeStr: formatTime(clampedStart),
          endTimeStr: formatTime(clampedEnd),
        };
      });
    });
  }, []);

  const handleAudioFileChange = async (file: File | null) => {
    if (!file) return;
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioFile(file);
    setAudioObjectUrl(nextUrl);
    setAuditionPlaying(false);
    setAuditionTime(0);
    setAudioDurationSec(0);
    setIsAnalyzingAudio(true);

    const quickDuration = await extractFastAudioDuration(file);
    if (quickDuration > 0) {
      applyDetectedDuration(quickDuration);
    }

    const analysis = await extractAudioAnalysis(file, 40);
    if (analysis.durationSec > 0) {
      applyDetectedDuration(analysis.durationSec);
    }
    setWaveformPeaks(analysis.peaks);
    setIsAnalyzingAudio(false);
  };

  const handleImageUpload = (
    file: File | null,
    setFile: (f: File | null) => void,
    prevUrl: string,
    setPreview: (u: string) => void
  ) => {
    if (!file) return;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    setFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const toggleAudition = useCallback(() => {
    const audio = previewAudioRef.current;
    if (!audio || !effectiveAudioSrc) return;
    if (audio.paused) {
      audio.play().catch(() => {});
      setAuditionPlaying(true);
    } else {
      audio.pause();
      setAuditionPlaying(false);
    }
  }, [effectiveAudioSrc]);

  const updateTrack = (id: string, patch: Partial<EditableTrack>) => {
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const addTrack = () => {
    const lastTrack = tracks[tracks.length - 1];
    const nextStartSec = lastTrack ? parseTimeToSec(lastTrack.endTimeStr) + 1 : 0;
    const clampedStart = Math.min(nextStartSec, Math.max(0, audioDurationSec - 10));
    const nextEndSec = Math.max(clampedStart + 30, audioDurationSec);

    setTracks((prev) => [
      ...prev,
      {
        id: `edit-${Date.now()}`,
        title: `Louvor ${String(prev.length + 1).padStart(2, '0')}`,
        artist: ministryName || 'Ministério Local',
        startTimeStr: formatTime(clampedStart),
        endTimeStr: formatTime(Math.min(nextEndSec, audioDurationSec || nextEndSec)),
        lyricsText: '',
      },
    ]);
  };

  const removeTrack = (id: string) => {
    if (tracks.length <= 1) return;
    setTracks((prev) => prev.filter((t) => t.id !== id));
  };

  const moveTrack = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tracks.length) return;
    setTracks((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const syncTitleFromTracks = () => {
    const parts = tracks
      .map((t) => t.title.trim().toUpperCase())
      .filter(Boolean);
    if (parts.length > 0) {
      setTitleText(parts.join(' + '));
    }
  };

  const resetFormToNew = useCallback(() => {
    setEditingSlug(null);
    setPublishError(null);
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    if (ministryPreviewUrl) URL.revokeObjectURL(ministryPreviewUrl);
    if (stylePreviewUrl) URL.revokeObjectURL(stylePreviewUrl);
    if (videoThumbPreviewUrl) URL.revokeObjectURL(videoThumbPreviewUrl);
    setAudioFile(null);
    setAudioObjectUrl('');
    setAudioUrlInput('');
    setAudioDurationSec(0);
    setWaveformPeaks(DEFAULT_WAVEFORM_PEAKS);
    setAuditionPlaying(false);
    setAuditionTime(0);

    setDefaultTheme('light');
    setPreviewTheme('light');
    setHeaderKicker('GRAVAÇÃO AO VIVO');
    setHeaderBrand('REC Music');
    setBadgeLabel('Culto de Avivamento');
    setTitleText('');
    setRecordedIsoDate(browserTodayIso);
    setCustomRecordedDate(
      browserTodayIso ? formatPortugueseLongDate(browserTodayIso) : ''
    );
    setRhythmStart('medio');
    setRhythmEnd('medio');

    setTracks([
      {
        id: `edit-${Date.now()}-1`,
        title: '',
        artist: '',
        startTimeStr: '00:00',
        endTimeStr: '00:00',
        lyricsText: '',
      },
    ]);

    setMinistryKicker('MINISTRAÇÃO');
    setMinistryName('');
    setMinistryRole('Voz & Teclado');
    setMinistryImageUrl(WORSHIP_SESSION.ministry.imageUrl);
    setMinistryFile(null);
    setMinistryPreviewUrl('');
    setMinistryBio('');

    setStyleKicker('ESTILO & RAIZ');
    setStyleName('Contemporâneo');
    setStyleSubtitle('Adoração Congregacional');
    setStyleImageUrl(WORSHIP_SESSION.styleCategory.imageUrl);
    setStyleFile(null);
    setStylePreviewUrl('');
    setStyleDescription('');

    setVideoEnabled(true);
    setVideoTitle('Culto em Vídeo');
    setVideoSubtitle('Disponível no canal oficial');
    setVideoBadge('TRANSMISSÃO AO VIVO');
    setVideoCtaText('Ir direto para o momento do louvor');
    setVideoTimestampLabel('Início em 00:00');
    setVideoUrl('');
    setVideoThumbUrl(WORSHIP_SESSION.videoBroadcast.thumbnailUrl);
    setVideoThumbFile(null);
    setVideoThumbPreviewUrl('');
    setVideoNotes('');
  }, [
    audioObjectUrl,
    browserTodayIso,
    ministryPreviewUrl,
    stylePreviewUrl,
    videoThumbPreviewUrl,
  ]);

  const loadSessionIntoEditor = useCallback(
    (session: WorshipSession) => {
      setPublishError(null);
      setEditingSlug(session.slug);
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      if (ministryPreviewUrl) URL.revokeObjectURL(ministryPreviewUrl);
      if (stylePreviewUrl) URL.revokeObjectURL(stylePreviewUrl);
      if (videoThumbPreviewUrl) URL.revokeObjectURL(videoThumbPreviewUrl);

      setAudioFile(null);
      setAudioObjectUrl('');
      setAudioUrlInput(session.audioSrc || '');
      setAudioDurationSec(session.defaultDurationSec || 0);
      setWaveformPeaks(
        session.waveformPeaks && session.waveformPeaks.length > 0
          ? session.waveformPeaks
          : DEFAULT_WAVEFORM_PEAKS
      );
      setAuditionPlaying(false);
      setAuditionTime(0);

      const theme = session.defaultTheme === 'dark' ? 'dark' : 'light';
      setDefaultTheme(theme);
      setPreviewTheme(theme);
      setHeaderKicker(session.headerKicker || 'GRAVAÇÃO AO VIVO');
      setHeaderBrand(formatBrandName(session.headerBrand));
      setBadgeLabel(session.badgeLabel || 'Culto de Adoração');
      setTitleText(session.titleParts.join(' + '));
      setRecordedIsoDate(session.recordedIsoDate || '');
      setCustomRecordedDate(session.recordedDate || '');
      const resolvedRhythm = resolveSessionRhythm(session);
      setRhythmStart(resolvedRhythm.start);
      setRhythmEnd(resolvedRhythm.end);

      setTracks(
        session.tracks.length > 0
          ? session.tracks.map((tr, i) => ({
              id: tr.id || `edit-${Date.now()}-${i}`,
              title: tr.title || '',
              artist: tr.artist || '',
              startTimeStr: formatTime(tr.startSec || 0),
              endTimeStr: formatTime(tr.endSec || 0),
              lyricsText: Array.isArray(tr.lyrics) ? tr.lyrics.join('\n') : '',
            }))
          : createDefaultTracks()
      );

      setMinistryKicker(session.ministry?.kicker || 'MINISTRAÇÃO');
      setMinistryName(session.ministry?.name || '');
      setMinistryRole(session.ministry?.role || '');
      setMinistryImageUrl(session.ministry?.imageUrl || '');
      setMinistryFile(null);
      setMinistryPreviewUrl('');
      setMinistryBio(session.ministry?.bio || '');

      setStyleKicker(session.styleCategory?.kicker || 'ESTILO & RAIZ');
      setStyleName(session.styleCategory?.name || 'Contemporâneo');
      setStyleSubtitle(session.styleCategory?.subtitle || '');
      setStyleImageUrl(session.styleCategory?.imageUrl || '');
      setStyleFile(null);
      setStylePreviewUrl('');
      setStyleDescription(session.styleCategory?.description || '');

      setVideoEnabled(session.videoBroadcast?.enabled !== false);
      setVideoTitle(session.videoBroadcast?.title || 'Culto em Vídeo');
      setVideoSubtitle(
        session.videoBroadcast?.subtitle || 'Disponível no canal oficial'
      );
      setVideoBadge(session.videoBroadcast?.badge || 'TRANSMISSÃO AO VIVO');
      setVideoCtaText(
        session.videoBroadcast?.ctaText || 'Ir direto para o momento do louvor'
      );
      setVideoTimestampLabel(
        session.videoBroadcast?.timestampLabel || 'Início em 00:00'
      );
      setVideoUrl(session.videoBroadcast?.videoUrl || '');
      setVideoThumbUrl(session.videoBroadcast?.thumbnailUrl || '');
      setVideoThumbFile(null);
      setVideoThumbPreviewUrl('');
      setVideoNotes(session.videoBroadcast?.notes || '');
      setActiveTab('editor');
    },
    [audioObjectUrl, ministryPreviewUrl, stylePreviewUrl, videoThumbPreviewUrl]
  );

  const builtSession: WorshipSession = useMemo(() => {
    const titleParts = titleText
      .split('+')
      .map((s) => s.trim())
      .filter(Boolean);

    const normalizedTracks: MedleyTrack[] = tracks.map((t, idx) => {
      const startSec = parseTimeToSec(t.startTimeStr);
      const endSec = Math.max(startSec, parseTimeToSec(t.endTimeStr));
      return {
        id: t.id,
        number: String(idx + 1).padStart(2, '0'),
        title: t.title.trim() || `Faixa ${idx + 1}`,
        artist: t.artist.trim() || ministryName || 'Ministração',
        startSec,
        endSec,
        timeRangeLabel: `${formatTime(startSec)} - ${formatTime(endSec)}`,
        lyrics: t.lyricsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      };
    });

    const resolvedParts =
      titleParts.length > 0 ? titleParts : [normalizedTracks[0]?.title || 'Nova Sessão'];

    const maxTrackEnd = normalizedTracks.reduce(
      (max, tr) => Math.max(max, tr.endSec),
      0
    );

    const resolvedSlug =
      editingSlug || slugify(resolvedParts.join('-')) || 'nova-sessao';

    return {
      id: `session-${resolvedSlug}`,
      slug: resolvedSlug,
      href: `/p/${resolvedSlug}`,
      isExample: false,
      defaultTheme,
      headerKicker: headerKicker.trim() || 'GRAVAÇÃO AO VIVO',
      headerBrand: formatBrandName(headerBrand),
      badgeLabel: badgeLabel.trim() || 'Culto de Avivamento',
      titleParts: resolvedParts,
      recordedDate: effectiveRecordedDate.trim() || 'Hoje',
      recordedIsoDate: activeIsoDate || undefined,
      recordedRelative: computedRelativePreview,
      audioSrc: audioUrlInput.trim() || audioObjectUrl,
      defaultDurationSec: audioDurationSec > 0 ? audioDurationSec : maxTrackEnd,
      waveformPeaks,
      tracks: normalizedTracks,
      ministry: {
        kicker: ministryKicker.trim() || 'MINISTRAÇÃO',
        name: ministryName.trim() || 'Equipe de Louvor',
        role: ministryRole.trim() || 'Voz & Instrumentos',
        imageUrl: ministryPreviewUrl || ministryImageUrl.trim(),
        bio: ministryBio.trim(),
      },
      styleCategory: {
        kicker: styleKicker.trim() || 'ESTILO & RAIZ',
        name: styleName.trim() || 'Adoração',
        subtitle: styleSubtitle.trim() || 'Culto ao Vivo',
        imageUrl: stylePreviewUrl || styleImageUrl.trim(),
        description: styleDescription.trim(),
      },
      rhythm: {
        start: rhythmStart,
        end: rhythmEnd,
      },
      videoBroadcast: {
        enabled: videoEnabled,
        title: videoTitle.trim() || 'Culto em Vídeo',
        subtitle: videoSubtitle.trim() || 'Disponível no canal oficial',
        badge: videoBadge.trim() || 'TRANSMISSÃO AO VIVO',
        ctaText: videoCtaText.trim() || 'Ir direto para o momento do louvor',
        timestampLabel: videoTimestampLabel.trim() || 'Início em 00:00',
        thumbnailUrl: videoThumbPreviewUrl || videoThumbUrl.trim(),
        videoUrl: videoUrl.trim() || undefined,
        notes: videoNotes.trim(),
      },
    };
  }, [
    activeIsoDate,
    audioDurationSec,
    audioObjectUrl,
    audioUrlInput,
    badgeLabel,
    computedRelativePreview,
    defaultTheme,
    editingSlug,
    effectiveRecordedDate,
    headerBrand,
    headerKicker,
    ministryBio,
    ministryImageUrl,
    ministryKicker,
    ministryName,
    ministryPreviewUrl,
    ministryRole,
    rhythmEnd,
    rhythmStart,
    styleDescription,
    styleImageUrl,
    styleKicker,
    styleName,
    stylePreviewUrl,
    styleSubtitle,
    titleText,
    tracks,
    videoBadge,
    videoCtaText,
    videoEnabled,
    videoNotes,
    videoSubtitle,
    videoThumbPreviewUrl,
    videoThumbUrl,
    videoTimestampLabel,
    videoTitle,
    videoUrl,
    waveformPeaks,
  ]);

  const persistCatalogList = useCallback(async (nextList: WorshipSession[]) => {
    const cleanList = stripWaveformFromSessions(nextList);
    setCatalogSessions(cleanList);
    setHasPendingGithubSync(true);
    setGithubSyncNotice(null);

    const backupPayload: WorshipBackupFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      sessions: cleanList,
    };

    try {
      localStorage.setItem(DRAFT_CATALOG_KEY, JSON.stringify(backupPayload));
    } catch {
      // Ignore storage quota issues
    }

    try {
      const res = await fetch('/api/catalog/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backupPayload),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.backup?.sessions) {
          setCatalogSessions(data.backup.sessions);
        }
        setSyncStatus({
          kind: 'export-needed',
          message:
            'Alteração pronta! Clique em "Atualizar no sistema" abaixo para publicar direto no GitHub.',
        });
      } else {
        setSyncStatus({
          kind: 'error',
          message: data.error || 'Erro ao sincronizar catálogo.',
        });
      }
    } catch {
      setSyncStatus({
        kind: 'export-needed',
        message:
          'Alteração salva localmente. Clique em "Atualizar no sistema" ou "Salvar .json".',
      });
    }
  }, []);

  const handleSaveToCatalog = async () => {
    setPublishError(null);
    if (!titleText.trim()) {
      setPublishError('Informe o título principal do momento de louvor.');
      return;
    }

    let resolvedAudioSrc = audioUrlInput.trim();
    let resolvedMinistryImg = ministryImageUrl.trim();
    let resolvedStyleImg = styleImageUrl.trim();
    let resolvedVideoThumb = videoThumbUrl.trim();

    if (!resolvedAudioSrc && !audioFile) {
      setPublishError(
        'Cole o link direto do MP3 (recomendado para o backup único) ou envie um arquivo de áudio.'
      );
      return;
    }

    setIsSavingCatalog(true);
    try {
      // Se enviou arquivos locais sem URL externa, tenta enviar para /api/posts para obter URLs locais
      if ((!resolvedAudioSrc && audioFile) || ministryFile || styleFile || videoThumbFile) {
        const fd = new FormData();
        const tempPayload: WorshipSession = {
          ...builtSession,
          audioSrc: resolvedAudioSrc,
          ministry: { ...builtSession.ministry, imageUrl: resolvedMinistryImg },
          styleCategory: {
            ...builtSession.styleCategory,
            imageUrl: resolvedStyleImg,
          },
          videoBroadcast: {
            ...builtSession.videoBroadcast,
            thumbnailUrl: resolvedVideoThumb,
          },
        };
        fd.append('payload', JSON.stringify(tempPayload));
        if (!resolvedAudioSrc && audioFile) fd.append('audioFile', audioFile);
        if (ministryFile) fd.append('ministryImageFile', ministryFile);
        if (styleFile) fd.append('styleImageFile', styleFile);
        if (videoThumbFile) fd.append('videoThumbnailFile', videoThumbFile);

        const uploadRes = await fetch('/api/posts', { method: 'POST', body: fd });
        if (uploadRes.ok) {
          const uploadData = (await uploadRes.json()) as { post?: WorshipSession };
          if (uploadData.post) {
            if (!resolvedAudioSrc) resolvedAudioSrc = uploadData.post.audioSrc;
            if (ministryFile) resolvedMinistryImg = uploadData.post.ministry.imageUrl;
            if (styleFile) resolvedStyleImg = uploadData.post.styleCategory.imageUrl;
            if (videoThumbFile) {
              resolvedVideoThumb = uploadData.post.videoBroadcast.thumbnailUrl;
            }
          }
        }
      }

      const existing = editingSlug
        ? catalogSessions.find((s) => s.slug === editingSlug)
        : null;

      let finalSlug = editingSlug || builtSession.slug;
      if (!editingSlug) {
        const usedSlugs = new Set(catalogSessions.map((s) => s.slug));
        const base = finalSlug;
        let counter = 2;
        while (usedSlugs.has(finalSlug)) {
          finalSlug = `${base}-${counter}`;
          counter++;
        }
      }

      const cleanSession: WorshipSession = {
        ...builtSession,
        id: existing?.id || `session-${finalSlug}`,
        slug: finalSlug,
        href: `/p/${finalSlug}`,
        isExample: false,
        createdAt: existing?.createdAt || new Date().toISOString(),
        audioSrc: resolvedAudioSrc,
        ministry: { ...builtSession.ministry, imageUrl: resolvedMinistryImg },
        styleCategory: {
          ...builtSession.styleCategory,
          imageUrl: resolvedStyleImg,
        },
        videoBroadcast: {
          ...builtSession.videoBroadcast,
          thumbnailUrl: resolvedVideoThumb,
        },
      };
      delete cleanSession.waveformPeaks;

      const nextList = editingSlug
        ? catalogSessions.map((s) => (s.slug === editingSlug ? cleanSession : s))
        : [cleanSession, ...catalogSessions];

      setCatalogSessions(nextList);
      setEditingSlug(finalSlug);
      await persistCatalogList(nextList);
    } catch {
      setPublishError('Falha ao salvar louvor no acervo.');
    } finally {
      setIsSavingCatalog(false);
    }
  };

  const handleDeleteFromCatalog = async (slug: string) => {
    const nextList = catalogSessions.filter((s) => s.slug !== slug);
    setCatalogSessions(nextList);
    setConfirmDeleteSlug(null);
    if (editingSlug === slug) {
      resetFormToNew();
    }
    await persistCatalogList(nextList);
  };

  const buildBackupJsonString = useCallback(() => {
    const payload: WorshipBackupFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      sessions: stripWaveformFromSessions(catalogSessions),
    };
    return JSON.stringify(payload, null, 2);
  }, [catalogSessions]);

  const handleSyncToGithub = async () => {
    setIsSyncingGithub(true);
    setGithubSyncNotice(null);
    try {
      const cleanSessions = stripWaveformFromSessions(catalogSessions);
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessions: cleanSessions }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsToken?: boolean;
        error?: string;
        backup?: { sessions?: WorshipSession[] };
      };

      if (res.ok && data.ok) {
        try {
          localStorage.removeItem(DRAFT_CATALOG_KEY);
        } catch {
          // Ignore storage error
        }
        if (data.backup?.sessions) {
          setCatalogSessions(data.backup.sessions);
        }
        setHasPendingGithubSync(false);
        setSyncStatus({
          kind: 'saved-public',
          message: 'Catálogo publicado diretamente no GitHub (louvores.json).',
        });
        setGithubSyncNotice({
          kind: 'success',
          text: 'Atualizado no sistema (GitHub) com sucesso!',
        });
        setTimeout(() => setGithubSyncNotice(null), 5000);
      } else if (data.needsToken) {
        setGithubSyncNotice({
          kind: 'needs-token',
          text:
            data.error ||
            'Configure GITHUB_TOKEN nas variáveis do servidor para envio automático, ou use "Salvar .json".',
        });
      } else {
        setGithubSyncNotice({
          kind: 'error',
          text: data.error || 'Falha ao atualizar no GitHub.',
        });
      }
    } catch {
      setGithubSyncNotice({
        kind: 'error',
        text: 'Erro de conexão ao tentar enviar para o GitHub.',
      });
    } finally {
      setIsSyncingGithub(false);
    }
  };

  const handleExportBackupJson = () => {
    const json = buildBackupJsonString();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'louvores.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyBackupJson = async () => {
    try {
      await navigator.clipboard.writeText(buildBackupJsonString());
      setCopiedBackupJson(true);
      setTimeout(() => setCopiedBackupJson(false), 2200);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handleImportBackupFile = async (file: File | null) => {
    if (!file) return;
    setPublishError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const rawList = Array.isArray(parsed)
        ? parsed
        : parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { sessions?: unknown }).sessions)
        ? (parsed as { sessions: unknown[] }).sessions
        : null;

      if (!rawList) {
        setPublishError(
          'Arquivo JSON inválido. Use um backup exportado (louvores.json).'
        );
        return;
      }

      const validSessions = rawList.filter(
        (item): item is WorshipSession =>
          Boolean(
            item &&
              typeof item === 'object' &&
              'slug' in item &&
              'titleParts' in item
          )
      );

      setCatalogSessions(validSessions);
      await persistCatalogList(validSessions);
      if (validSessions.length > 0) {
        loadSessionIntoEditor(validSessions[0]);
      }
    } catch {
      setPublishError('Não foi possível ler o arquivo JSON selecionado.');
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalogSessions;
    return catalogSessions.filter((s) => {
      const rhythmLabel = formatRhythmBadgeLabel(resolveSessionRhythm(s));
      const hay = [
        s.titleParts.join(' '),
        s.ministry?.name || '',
        s.styleCategory?.name || '',
        s.badgeLabel || '',
        s.recordedDate || '',
        rhythmLabel,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [catalogSessions, searchQuery]);

  // Gráficos & Top 3 Preenchimento Rápido calculados direto do acervo local (sem IA)
  const studioInsights = useMemo(() => {
    const totalTracks = catalogSessions.reduce(
      (sum, s) => sum + (s.tracks?.length || 0),
      0
    );
    const totalDurationSec = catalogSessions.reduce(
      (sum, s) => sum + (s.defaultDurationSec || 0),
      0
    );

    const minMap = new Map<
      string,
      {
        kicker: string;
        name: string;
        role: string;
        imageUrl: string;
        bio: string;
        count: number;
      }
    >();
    const cultMap = new Map<
      string,
      {
        badgeLabel: string;
        headerKicker: string;
        videoTitle: string;
        videoSubtitle: string;
        videoBadge: string;
        videoCtaText: string;
        videoNotes: string;
        videoThumbUrl: string;
        count: number;
      }
    >();
    const styleMap = new Map<
      string,
      {
        kicker: string;
        name: string;
        subtitle: string;
        imageUrl: string;
        description: string;
        count: number;
      }
    >();
    const artistCount = new Map<string, { name: string; count: number }>();

    for (const s of catalogSessions) {
      const mName = (s.ministry?.name || '').trim();
      if (mName) {
        const key = mName.toLowerCase();
        const ex = minMap.get(key);
        if (ex) {
          ex.count += 1;
          if (!ex.imageUrl && s.ministry?.imageUrl) ex.imageUrl = s.ministry.imageUrl;
          if (!ex.bio && s.ministry?.bio) ex.bio = s.ministry.bio;
        } else {
          minMap.set(key, {
            kicker: s.ministry?.kicker || 'MINISTRAÇÃO',
            name: mName,
            role: s.ministry?.role || 'Voz & Ministração',
            imageUrl: s.ministry?.imageUrl || '',
            bio: s.ministry?.bio || '',
            count: 1,
          });
        }
      }

      const bLabel = (s.badgeLabel || '').trim();
      const vSub = (s.videoBroadcast?.subtitle || '').trim();
      const vTitle = (s.videoBroadcast?.title || '').trim();
      if (bLabel || vSub || vTitle) {
        const key = `${bLabel.toLowerCase()}::${(vSub || vTitle).toLowerCase()}`;
        const ex = cultMap.get(key);
        if (ex) {
          ex.count += 1;
          if (!ex.videoNotes && s.videoBroadcast?.notes) ex.videoNotes = s.videoBroadcast.notes;
          if (!ex.videoThumbUrl && s.videoBroadcast?.thumbnailUrl) {
            ex.videoThumbUrl = s.videoBroadcast.thumbnailUrl;
          }
        } else {
          cultMap.set(key, {
            badgeLabel: bLabel || 'Culto de Avivamento',
            headerKicker: s.headerKicker || 'GRAVAÇÃO AO VIVO',
            videoTitle: vTitle || 'Culto em Vídeo',
            videoSubtitle: vSub || 'Disponível no canal oficial',
            videoBadge: s.videoBroadcast?.badge || 'TRANSMISSÃO AO VIVO',
            videoCtaText:
              s.videoBroadcast?.ctaText || 'Ir direto para o momento do louvor',
            videoNotes: s.videoBroadcast?.notes || '',
            videoThumbUrl: s.videoBroadcast?.thumbnailUrl || '',
            count: 1,
          });
        }
      }

      const stName = (s.styleCategory?.name || '').trim();
      if (stName) {
        const key = stName.toLowerCase();
        const ex = styleMap.get(key);
        if (ex) {
          ex.count += 1;
        } else {
          styleMap.set(key, {
            kicker: s.styleCategory?.kicker || 'ESTILO & RAIZ',
            name: stName,
            subtitle: s.styleCategory?.subtitle || 'Adoração Congregacional',
            imageUrl: s.styleCategory?.imageUrl || '',
            description: s.styleCategory?.description || '',
            count: 1,
          });
        }
      }

      for (const tr of s.tracks || []) {
        const aName = (tr.artist || '').trim();
        if (!aName) continue;
        const key = aName.toLowerCase();
        const ex = artistCount.get(key);
        if (ex) ex.count += 1;
        else artistCount.set(key, { name: aName, count: 1 });
      }
    }

    const sortedMinistries = Array.from(minMap.values()).sort(
      (a, b) => b.count - a.count
    );
    const sortedStyles = Array.from(styleMap.values()).sort(
      (a, b) => b.count - a.count
    );
    const sortedCults = Array.from(cultMap.values()).sort(
      (a, b) => b.count - a.count
    );
    const topArtists = Array.from(artistCount.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const rhythmCounts: Record<WorshipRhythmLevel, number> = {
      calmo: 0,
      medio: 0,
      agitado: 0,
    };
    for (const s of catalogSessions) {
      const r = resolveSessionRhythm(s);
      rhythmCounts[r.start] = (rhythmCounts[r.start] || 0) + 1;
    }

    return {
      totalSessions: catalogSessions.length,
      totalTracks,
      totalDurationSec,
      uniqueMinistries: sortedMinistries.length,
      top3Ministries: sortedMinistries.slice(0, 3),
      chartMinistries: sortedMinistries.slice(0, 5),
      allMinistriesCount: sortedMinistries,
      top3Cults: sortedCults.slice(0, 3),
      allCultsCount: sortedCults,
      top3Styles: sortedStyles.slice(0, 3),
      chartStyles: sortedStyles.slice(0, 5),
      allStylesCount: sortedStyles,
      topArtists,
      rhythmCounts,
    };
  }, [catalogSessions]);

  const applyMinistryPreset = useCallback(
    (preset: {
      kicker: string;
      name: string;
      role: string;
      imageUrl: string;
      bio: string;
    }) => {
      if (ministryPreviewUrl) URL.revokeObjectURL(ministryPreviewUrl);
      setMinistryFile(null);
      setMinistryPreviewUrl('');
      setMinistryKicker(preset.kicker || 'MINISTRAÇÃO');
      setMinistryName(preset.name);
      setMinistryRole(preset.role);
      if (preset.imageUrl) setMinistryImageUrl(preset.imageUrl);
      if (preset.bio) setMinistryBio(preset.bio);
    },
    [ministryPreviewUrl]
  );

  const applyCultPreset = useCallback(
    (preset: {
      badgeLabel: string;
      headerKicker: string;
      videoTitle: string;
      videoSubtitle: string;
      videoBadge: string;
      videoCtaText: string;
      videoNotes: string;
      videoThumbUrl: string;
    }) => {
      setBadgeLabel(preset.badgeLabel);
      setHeaderKicker(preset.headerKicker);
      setVideoEnabled(true);
      setVideoTitle(preset.videoTitle);
      setVideoSubtitle(preset.videoSubtitle);
      setVideoBadge(preset.videoBadge);
      setVideoCtaText(preset.videoCtaText);
      if (preset.videoNotes) setVideoNotes(preset.videoNotes);
      if (preset.videoThumbUrl) setVideoThumbUrl(preset.videoThumbUrl);
    },
    []
  );

  const applyStylePreset = useCallback(
    (preset: {
      kicker: string;
      name: string;
      subtitle: string;
      imageUrl: string;
      description: string;
    }) => {
      if (stylePreviewUrl) URL.revokeObjectURL(stylePreviewUrl);
      setStyleFile(null);
      setStylePreviewUrl('');
      setStyleKicker(preset.kicker || 'ESTILO & RAIZ');
      setStyleName(preset.name);
      setStyleSubtitle(preset.subtitle);
      if (preset.imageUrl) setStyleImageUrl(preset.imageUrl);
      if (preset.description) setStyleDescription(preset.description);
    },
    [stylePreviewUrl]
  );

  const generatedHtmlPreview = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const resolveForHtml = (src: string) =>
      src.startsWith('/') && origin ? `${origin}${src}` : src;

    return generateStandaloneWorshipHtml(builtSession, {
      audioSrcOverride: resolveForHtml(builtSession.audioSrc || 'audio.mp3'),
      ministryImgOverride: resolveForHtml(builtSession.ministry.imageUrl),
      styleImgOverride: resolveForHtml(builtSession.styleCategory.imageUrl),
      videoThumbOverride: resolveForHtml(builtSession.videoBroadcast.thumbnailUrl),
    });
  }, [builtSession]);

  const buildFinalHtmlForExport = async (): Promise<string> => {
    let audioOverride = builtSession.audioSrc;
    let ministryOverride = builtSession.ministry.imageUrl;
    let styleOverride = builtSession.styleCategory.imageUrl;
    let videoOverride = builtSession.videoBroadcast.thumbnailUrl;

    if (embedAssetsInHtml) {
      if (audioFile && audioFile.size <= 35 * 1024 * 1024) {
        audioOverride = await fileToDataUrl(audioFile);
      }
      if (ministryFile) ministryOverride = await fileToDataUrl(ministryFile);
      if (styleFile) styleOverride = await fileToDataUrl(styleFile);
      if (videoThumbFile) videoOverride = await fileToDataUrl(videoThumbFile);
    }

    const origin = window.location.origin;
    const normalizeUrl = (u: string) => {
      if (!u) return '';
      if (u.startsWith('data:') || u.startsWith('http')) return u;
      if (u.startsWith('/')) return `${origin}${u}`;
      return u;
    };

    return generateStandaloneWorshipHtml(builtSession, {
      audioSrcOverride: normalizeUrl(audioOverride),
      ministryImgOverride: normalizeUrl(ministryOverride),
      styleImgOverride: normalizeUrl(styleOverride),
      videoThumbOverride: normalizeUrl(videoOverride),
    });
  };

  const handleDownloadHtml = async () => {
    setIsExportingHtml(true);
    try {
      const html = await buildFinalHtmlForExport();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${builtSession.slug}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExportingHtml(false);
    }
  };

  const handleCopyHtml = async () => {
    setIsExportingHtml(true);
    try {
      const html = await buildFinalHtmlForExport();
      await navigator.clipboard.writeText(html);
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 2200);
    } finally {
      setIsExportingHtml(false);
    }
  };

  const handleAdminLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    router.refresh();
  };

  const handleEditFromCrm = useCallback(
    (session: WorshipSession) => {
      loadSessionIntoEditor(session);
      setWorkspace('studio');
    },
    [loadSessionIntoEditor]
  );

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-white flex flex-col lg:flex-row">
      {/* Áudio de audição do editor */}
      <audio
        ref={previewAudioRef}
        src={effectiveAudioSrc || undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            applyDetectedDuration(d);
          }
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            applyDetectedDuration(d);
          }
        }}
        onTimeUpdate={(e) => setAuditionTime(e.currentTarget.currentTime)}
        onPlay={() => setAuditionPlaying(true)}
        onPause={() => setAuditionPlaying(false)}
        onEnded={() => setAuditionPlaying(false)}
      />

      {/* Input oculto para importar backup JSON */}
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={(e) => {
          void handleImportBackupFile(e.target.files?.[0] || null);
          e.target.value = '';
        }}
        className="sr-only"
      />

      {/* Sidebar Lateral Desktop (Estilo Bento Dark) */}
      <aside className="hidden lg:flex lg:w-20 xl:w-60 shrink-0 bg-[#121216] border-r border-white/[0.07] flex-col justify-between py-6 px-3 sticky top-0 h-screen">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2.5 px-2 justify-center xl:justify-start">
            <div className="w-10 h-10 rounded-full bg-white text-[#111115] flex items-center justify-center font-display text-[17px] tracking-wider shrink-0 shadow-md">
              R
            </div>
            <div className="hidden xl:flex flex-col min-w-0">
              <span className="font-sans text-[14px] font-bold text-white leading-tight truncate">
                REC Music
              </span>
              <span className="font-condensed text-[10px] uppercase tracking-[0.16em] text-[#8CA6FF]">
                Admin &amp; CRM
              </span>
            </div>
          </div>

          <nav className="flex flex-col gap-2">
            {[
              {
                id: 'crm' as const,
                label: 'CRM & Estatísticas',
                icon: LayoutDashboard,
              },
              {
                id: 'users' as const,
                label: 'Contas & Perfis',
                icon: Users,
              },
              {
                id: 'studio' as const,
                label: 'Gerenciador Antigo',
                icon: Music,
              },
              {
                id: 'new-manager' as const,
                label: 'Gerenciador Novo',
                icon: Sparkles,
              },
              {
                id: 'stats' as const,
                label: 'Estatísticas',
                icon: BarChart3,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = workspace === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setWorkspace(item.id)}
                  title={item.label}
                  className={`h-11 px-3 rounded-2xl flex items-center justify-center xl:justify-start gap-3 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#111115] font-bold shadow-md'
                      : 'text-white/55 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="hidden xl:inline font-sans text-[13px] truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/"
            title="Ver Site Público"
            className="h-11 px-3 rounded-2xl border border-white/10 text-white/75 hover:text-white hover:bg-white/[0.06] flex items-center justify-center xl:justify-start gap-3 transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline font-sans text-[13px] font-medium">
              Ver Site
            </span>
          </Link>

          <button
            type="button"
            onClick={() => void handleAdminLogout()}
            title="Sair do Painel"
            className="h-11 px-3 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-300 flex items-center justify-center xl:justify-start gap-3 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline font-sans text-[13px] font-medium">
              Sair
            </span>
          </button>
        </div>
      </aside>

      {/* Top Bar Mobile (< lg) */}
      <header className="lg:hidden sticky top-0 z-40 pt-safe bg-[#121216]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-white text-[#111115] flex items-center justify-center font-display text-[15px]">
              R
            </div>
            <span className="font-sans text-[14px] font-bold text-white">
              Painel Admin
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              className="h-8 px-2.5 rounded-lg bg-white/[0.07] text-white/80 text-[11.5px] font-medium inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Site</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              className="h-8 px-2.5 rounded-lg bg-red-500/15 text-red-300 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        <div className="px-4 pb-2.5 grid grid-cols-5 gap-1">
          {[
            { id: 'crm' as const, label: 'CRM' },
            { id: 'users' as const, label: 'Contas' },
            { id: 'studio' as const, label: 'Antigo' },
            { id: 'new-manager' as const, label: 'Novo' },
            { id: 'stats' as const, label: 'Stats' },
          ].map((tab) => (
            <button
              key={`mob-ws-${tab.id}`}
              type="button"
              onClick={() => setWorkspace(tab.id)}
              className={`h-9 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors ${
                workspace === tab.id
                  ? 'bg-white text-[#111115]'
                  : 'bg-white/[0.06] text-white/65'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Área Principal */}
      <main className="flex-1 min-w-0 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-32 flex flex-col gap-6">
        {/* Greeting Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-sans text-[24px] sm:text-[30px] font-extrabold tracking-tight text-white">
              Olá, Admin!
            </h1>
            <p className="font-sans text-[13px] text-white/50 mt-0.5">
              {workspace === 'crm'
                ? 'Acompanhe visualizações privadas, estatísticas do acervo e resumo das contas.'
                : workspace === 'users'
                ? 'Gerencie contas Google cadastradas no Supabase, edite nomes e veja os louvores ouvidos.'
                : workspace === 'new-manager'
                ? `Gerenciador Novo passo a passo com ondas visuais (${catalogSessions.length} louvores).`
                : workspace === 'stats'
                ? 'Estatísticas completas dos louvores, cantores e estilos do catálogo.'
                : `Gerenciador Antigo — edite ou exporte sessões (${catalogSessions.length} louvores).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchCrmData()}
              className="h-9 px-3.5 rounded-full bg-[#16161B] border border-white/10 hover:bg-white/[0.08] text-white/85 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${crmLoading ? 'animate-spin' : ''}`}
              />
              <span>Atualizar CRM</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWorkspace('new-manager');
              }}
              className="h-9 px-3.5 rounded-full bg-[#E85D24] hover:opacity-95 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gerenciador Novo</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="h-9 px-3.5 rounded-full bg-[#16161B] border border-white/10 hover:bg-white/[0.08] text-white/85 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#FF8A5B]" />
              <span>Importar .json</span>
            </button>

            <button
              type="button"
              onClick={handleExportBackupJson}
              className="h-9 px-4 rounded-full bg-white text-[#111115] hover:opacity-95 text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-[#3164F4]" />
              <span>Exportar louvores.json ({catalogSessions.length})</span>
            </button>
          </div>
        </div>

        {/* WORKSPACE 1: CRM & ESTATÍSTICAS */}
        {workspace === 'crm' && (
          <AdminCrmOverview
            mode="overview"
            crmData={crmData}
            crmLoading={crmLoading}
            catalogSessions={catalogSessions}
            onRefreshCrm={() => void fetchCrmData()}
            onJumpToUsers={() => setWorkspace('users')}
            onJumpToCatalog={() => setWorkspace('studio')}
            onEditSession={handleEditFromCrm}
          />
        )}

        {/* WORKSPACE 2: GERENCIADOR DE CONTAS & PERFIS */}
        {workspace === 'users' && (
          <AdminCrmOverview
            mode="users"
            crmData={crmData}
            crmLoading={crmLoading}
            catalogSessions={catalogSessions}
            onRefreshCrm={() => void fetchCrmData()}
            onJumpToUsers={() => setWorkspace('users')}
            onJumpToCatalog={() => setWorkspace('studio')}
            onEditSession={handleEditFromCrm}
          />
        )}

        {/* WORKSPACE 3B: GERENCIADOR NOVO (CRIATIVO POR ETAPAS) */}
        {workspace === 'new-manager' && (
          <NewWorshipManager
            catalogSessions={catalogSessions}
            crmData={crmData}
            onSaveCatalogList={persistCatalogList}
          />
        )}

        {/* WORKSPACE 3C: ESTATÍSTICAS EXCLUSIVAS DO CATÁLOGO */}
        {workspace === 'stats' && (
          <section className="flex flex-col gap-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4">
                <span className="font-condensed text-[11px] uppercase tracking-wider text-white/45 font-bold block">
                  Total de Louvores
                </span>
                <span className="font-sans text-[28px] font-extrabold text-white tabular-nums mt-1 block">
                  {studioInsights.totalSessions}
                </span>
              </div>
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4">
                <span className="font-condensed text-[11px] uppercase tracking-wider text-white/45 font-bold block">
                  Total de Músicas
                </span>
                <span className="font-sans text-[28px] font-extrabold text-[#8CA6FF] tabular-nums mt-1 block">
                  {studioInsights.totalTracks}
                </span>
              </div>
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4">
                <span className="font-condensed text-[11px] uppercase tracking-wider text-white/45 font-bold block">
                  Tempo de Acervo
                </span>
                <span className="font-sans text-[28px] font-extrabold text-white tabular-nums mt-1 block">
                  {Math.max(1, Math.round(studioInsights.totalDurationSec / 60))} min
                </span>
              </div>
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4">
                <span className="font-condensed text-[11px] uppercase tracking-wider text-white/45 font-bold block">
                  Cantores / Ministérios
                </span>
                <span className="font-sans text-[28px] font-extrabold text-[#FF8A5B] tabular-nums mt-1 block">
                  {studioInsights.uniqueMinistries}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Ranking de Cantores */}
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-3">
                <h2 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
                  <Mic2 className="w-4 h-4 text-[#8CA6FF]" />
                  <span>Cantores Mais Frequentes</span>
                </h2>
                <div className="flex flex-col gap-2.5">
                  {studioInsights.allMinistriesCount.map((m) => {
                    const maxC = studioInsights.allMinistriesCount[0]?.count || 1;
                    const pct = Math.max(10, Math.round((m.count / maxC) * 100));
                    return (
                      <div key={`st-min-${m.name}`} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[12px] font-medium">
                          <span className="text-white truncate">{m.name}</span>
                          <span className="text-[#8CA6FF] font-mono font-bold tabular-nums">
                            {m.count}x
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#6487FF]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Distribuição por Estilo & Ritmo */}
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-4">
                <h2 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#FF8A5B]" />
                  <span>Estilos &amp; Ritmos</span>
                </h2>
                <div className="flex flex-col gap-2.5">
                  {studioInsights.allStylesCount.map((st) => {
                    const maxS = studioInsights.allStylesCount[0]?.count || 1;
                    const pct = Math.max(10, Math.round((st.count / maxS) * 100));
                    return (
                      <div key={`st-style-${st.name}`} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[12px] font-medium">
                          <span className="text-white truncate">{st.name}</span>
                          <span className="text-[#FF8A5B] font-mono font-bold tabular-nums">
                            {st.count}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#E85D24]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-white/[0.08] grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#0E0E12] p-2.5">
                    <span className="text-[10px] uppercase text-white/45 font-bold block">
                      Calmo
                    </span>
                    <span className="text-[18px] font-extrabold text-white tabular-nums">
                      {studioInsights.rhythmCounts.calmo}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#0E0E12] p-2.5">
                    <span className="text-[10px] uppercase text-white/45 font-bold block">
                      Médio
                    </span>
                    <span className="text-[18px] font-extrabold text-[#8CA6FF] tabular-nums">
                      {studioInsights.rhythmCounts.medio}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#0E0E12] p-2.5">
                    <span className="text-[10px] uppercase text-white/45 font-bold block">
                      Agitado
                    </span>
                    <span className="text-[18px] font-extrabold text-[#FF8A5B] tabular-nums">
                      {studioInsights.rhythmCounts.agitado}
                    </span>
                  </div>
                </div>
              </div>

              {/* Louvores Mais Visualizados */}
              <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-3">
                <h2 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#8CA6FF]" />
                  <span>Mais Acessados no Catálogo</span>
                </h2>
                <div className="flex flex-col divide-y divide-white/[0.06]">
                  {[...catalogSessions]
                    .sort(
                      (a, b) =>
                        (crmData?.viewsBySlug?.[b.slug]?.viewCount || 0) -
                        (crmData?.viewsBySlug?.[a.slug]?.viewCount || 0)
                    )
                    .slice(0, 7)
                    .map((item, idx) => {
                      const views = crmData?.viewsBySlug?.[item.slug]?.viewCount || 0;
                      return (
                        <div
                          key={`stat-view-${item.slug}`}
                          className="py-2.5 flex items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-mono text-white/40 w-4 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="text-white font-semibold truncate">
                              {item.titleParts.join(' + ')}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#8CA6FF] font-mono font-bold tabular-nums shrink-0">
                            {views}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* WORKSPACE 3: ESTÚDIO & GERENCIADOR DE LOUVORES */}
        {workspace === 'studio' && (
          <div className="flex flex-col gap-6">
            {/* Abas mobile do Estúdio */}
            <div className="lg:hidden grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setActiveTab('editor')}
                className={`h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'editor'
                    ? 'bg-white text-[#111115]'
                    : 'text-white/60'
                }`}
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'preview'
                    ? 'bg-white text-[#111115]'
                    : 'text-white/60'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('html')}
                className={`h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'html'
                    ? 'bg-white text-[#111115]'
                    : 'text-white/60'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>HTML</span>
              </button>
            </div>

            {/* PAINEL DE GERENCIAMENTO DO ACERVO ÚNICO (louvores.json) */}
            <section className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center shrink-0">
                    <FolderSync className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-sans text-[15px] font-bold text-white">
                      Acervo Centralizado (GitHub · louvores.json)
                    </h2>
                    <p className="font-sans text-[12px] text-white/50 mt-0.5">
                      O site lê automaticamente do GitHub. Edite aqui e exporte o louvores.json para atualizar lá quando quiser.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBackupJson}
                    className="h-9 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[12px] font-semibold text-white/85 flex items-center gap-1.5 cursor-pointer hover:bg-white/[0.06]"
                  >
                    {copiedBackupJson ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>JSON Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#8CA6FF]" />
                        <span>Copiar JSON</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void fetchServerCatalog(true)}
                    className="h-9 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[12px] font-semibold text-white/85 flex items-center gap-1.5 cursor-pointer hover:bg-white/[0.06]"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#8CA6FF]" />
                    <span>Recarregar do GitHub</span>
                  </button>
                </div>
              </div>

              {syncStatus.message && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-[12px] font-medium border flex items-center justify-between gap-3 ${
                    syncStatus.kind === 'saved-public'
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                      : syncStatus.kind === 'error'
                      ? 'bg-red-500/10 border-red-400/30 text-red-200'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                  }`}
                >
                  <span>{syncStatus.message}</span>
                  {syncStatus.kind === 'export-needed' && (
                    <button
                      type="button"
                      onClick={handleExportBackupJson}
                      className="px-3 py-1 rounded-full bg-white text-[#111115] font-sans text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Baixar louvores.json
                    </button>
                  )}
                </div>
              )}

              {/* Barra de busca + Lista de Louvores */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar louvores do acervo por nome, ministro ou estilo..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white placeholder:text-white/35 focus:outline-none focus:border-[#6487FF]"
                  />
                </div>
                <span className="font-condensed text-[12px] uppercase tracking-wider font-bold text-white/50 tabular-nums shrink-0">
                  {filteredCatalog.length} de {catalogSessions.length} exibidos
                </span>
              </div>

              {loadingCatalog ? (
                <div className="py-6 text-center text-[13px] text-white/50">
                  Carregando catálogo...
                </div>
              ) : filteredCatalog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#0E0E12] px-4 py-5 text-center text-[13px] text-white/50">
                  {catalogSessions.length === 0
                    ? 'Nenhum louvor no arquivo louvores.json ainda. Preencha o formulário abaixo e clique em "Adicionar ao Acervo", ou importe um backup .json.'
                    : 'Nenhum louvor encontrado com esse filtro.'}
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0E0E12] divide-y divide-white/[0.06]">
                  {filteredCatalog.map((item, idx) => {
                    const isEditingThis = editingSlug === item.slug;
                    const isConfirmingDel = confirmDeleteSlug === item.slug;
                    const privateViews =
                      crmData?.viewsBySlug?.[item.slug]?.viewCount || 0;
                    return (
                      <div
                        key={item.slug}
                        className={`p-3 flex items-center justify-between gap-3 transition-colors ${
                          isEditingThis
                            ? 'bg-[#6487FF]/12'
                            : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-condensed text-[12px] font-bold text-white/45 w-5 text-center tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-sans text-[13px] font-semibold text-white truncate">
                                {item.titleParts.join(' + ')}
                              </p>
                              <span className="px-1.5 py-0.5 rounded bg-white/[0.08] text-[#FF8A5B] font-condensed text-[10px] uppercase tracking-wider font-bold shrink-0">
                                {formatRhythmBadgeLabel(resolveSessionRhythm(item))}
                              </span>
                              {isEditingThis && (
                                <span className="px-2 py-0.5 rounded bg-[#6487FF] text-white font-condensed text-[10px] uppercase tracking-wider font-bold shrink-0">
                                  Editando
                                </span>
                              )}
                            </div>
                            <p className="font-sans text-[11px] text-white/50 truncate">
                              {item.ministry?.name} • {item.styleCategory?.name} •{' '}
                              {item.recordedDate} •{' '}
                              {formatTime(item.defaultDurationSec)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            title="Visualizações privadas (apenas admin)"
                            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] text-[#8CA6FF] text-[11px] font-semibold tabular-nums mr-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>{privateViews}</span>
                          </span>

                          <button
                            type="button"
                            onClick={() => loadSessionIntoEditor(item)}
                            className="h-8 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-[#8CA6FF]" />
                            <span>Editar</span>
                          </button>

                          <Link
                            href={item.href || `/p/${item.slug}`}
                            target="_blank"
                            aria-label="Abrir página"
                            className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-white/70 hover:text-white flex items-center justify-center"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          {isConfirmingDel ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteFromCatalog(item.slug)}
                                className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSlug(null)}
                                aria-label="Cancelar exclusão"
                                className="w-8 h-8 rounded-lg bg-white/10 text-white/75 flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlug(item.slug)}
                              aria-label="Excluir louvor"
                              className="w-8 h-8 rounded-lg bg-white/[0.07] text-white/60 hover:text-red-400 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* PAINEL DE GRÁFICOS + PREENCHIMENTO RÁPIDO EM 1 CLIQUE */}
            {catalogSessions.length > 0 && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-5">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-sans text-[15px] font-bold text-white">
                        Estatísticas do Catálogo
                      </h2>
                      <p className="font-sans text-[11px] text-white/45">
                        Calculado automaticamente dos louvores publicados
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] px-3 py-2.5">
                      <span className="font-condensed text-[10px] uppercase tracking-wider text-white/45 font-bold block">
                        Sessões
                      </span>
                      <span className="font-sans text-[22px] font-extrabold text-white leading-tight tabular-nums">
                        {studioInsights.totalSessions}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] px-3 py-2.5">
                      <span className="font-condensed text-[10px] uppercase tracking-wider text-white/45 font-bold block">
                        Faixas
                      </span>
                      <span className="font-sans text-[22px] font-extrabold text-[#8CA6FF] leading-tight tabular-nums">
                        {studioInsights.totalTracks}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] px-3 py-2.5">
                      <span className="font-condensed text-[10px] uppercase tracking-wider text-white/45 font-bold block">
                        Duração Total
                      </span>
                      <span className="font-sans text-[22px] font-extrabold text-white leading-tight tabular-nums">
                        {Math.max(
                          1,
                          Math.round(studioInsights.totalDurationSec / 60)
                        )}
                        m
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] px-3 py-2.5">
                      <span className="font-condensed text-[10px] uppercase tracking-wider text-white/45 font-bold block">
                        Vozes
                      </span>
                      <span className="font-sans text-[22px] font-extrabold text-[#FF8A5B] leading-tight tabular-nums">
                        {studioInsights.uniqueMinistries}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-[#8CA6FF] flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />
                          Quem mais ministra
                        </span>
                        <span className="text-[10px] text-white/40 font-sans">
                          Participações
                        </span>
                      </div>
                      <div className="flex flex-col gap-2">
                        {studioInsights.chartMinistries.map((m) => {
                          const maxC =
                            studioInsights.chartMinistries[0]?.count || 1;
                          const pct = Math.max(
                            12,
                            Math.round((m.count / maxC) * 100)
                          );
                          return (
                            <div
                              key={`cm-${m.name}`}
                              className="flex flex-col gap-1"
                            >
                              <div className="flex items-center justify-between text-[11.5px] font-medium">
                                <span className="truncate text-white">
                                  {m.name}
                                </span>
                                <span className="font-condensed font-bold text-[#8CA6FF] tabular-nums ml-2">
                                  {m.count}x
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#6487FF]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-[#FF8A5B] flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" />
                          Estilos no Acervo
                        </span>
                        <span className="text-[10px] text-white/40 font-sans">
                          Distribuição
                        </span>
                      </div>
                      <div className="flex flex-col gap-2">
                        {studioInsights.chartStyles.map((st) => {
                          const maxS =
                            studioInsights.chartStyles[0]?.count || 1;
                          const pct = Math.max(
                            12,
                            Math.round((st.count / maxS) * 100)
                          );
                          return (
                            <div
                              key={`cs-${st.name}`}
                              className="flex flex-col gap-1"
                            >
                              <div className="flex items-center justify-between text-[11.5px] font-medium">
                                <span className="truncate text-white">
                                  {st.name}
                                </span>
                                <span className="font-condensed font-bold text-white/60 tabular-nums ml-2">
                                  {st.count}{' '}
                                  {st.count === 1 ? 'vez' : 'vezes'}
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#E85D24]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E85D24]/15 text-[#FF8A5B] flex items-center justify-center">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-sans text-[15px] font-bold text-white">
                        Preenchimento Rápido (1 Clique)
                      </h2>
                      <p className="font-sans text-[11px] text-white/45">
                        Os 3 mais usados de cada bloco
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-condensed text-[10.5px] uppercase tracking-wider font-bold text-white/55 flex items-center gap-1">
                      <Mic2 className="w-3 h-3 text-[#8CA6FF]" />
                      Top 3 quem louva
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
                      {studioInsights.top3Ministries.map((m) => {
                        const active =
                          ministryName.trim().toLowerCase() ===
                          m.name.toLowerCase();
                        return (
                          <button
                            key={`q-min-${m.name}`}
                            type="button"
                            onClick={() => applyMinistryPreset(m)}
                            className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                              active
                                ? 'bg-[#6487FF]/20 border-[#6487FF] text-white'
                                : 'bg-[#0E0E12] border-white/10 text-white/85 hover:border-white/30'
                            }`}
                          >
                            <div className="w-8 h-8 rounded-lg overflow-hidden bg-black shrink-0">
                              {m.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={m.imageUrl}
                                  alt={m.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white text-[10px] font-bold">
                                  {m.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11.5px] font-bold truncate leading-tight">
                                {m.name}
                              </div>
                              <div className="text-[10px] text-white/45 truncate">
                                {m.count}x usado
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {studioInsights.top3Cults.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-condensed text-[10.5px] uppercase tracking-wider font-bold text-white/55 flex items-center gap-1">
                        <Video className="w-3 h-3 text-[#FF8A5B]" />
                        Top 3 Culto &amp; Pastor
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {studioInsights.top3Cults.map((c, idx) => {
                          const active =
                            badgeLabel.trim().toLowerCase() ===
                              c.badgeLabel.toLowerCase() &&
                            videoSubtitle.trim().toLowerCase() ===
                              c.videoSubtitle.toLowerCase();
                          return (
                            <button
                              key={`q-cult-${idx}`}
                              type="button"
                              onClick={() => applyCultPreset(c)}
                              className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#E85D24] text-white border-[#E85D24]'
                                  : 'bg-[#0E0E12] border-white/10 text-white/85 hover:border-white/30'
                              }`}
                            >
                              <div className="text-[11px] font-bold leading-tight">
                                {c.badgeLabel}
                              </div>
                              <div
                                className={`text-[10px] truncate max-w-[175px] ${
                                  active ? 'text-white/85' : 'text-white/45'
                                }`}
                              >
                                {c.videoSubtitle} · {c.count}x
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {studioInsights.top3Styles.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-condensed text-[10.5px] uppercase tracking-wider font-bold text-white/55 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#8CA6FF]" />
                        Top 3 Estilos
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {studioInsights.top3Styles.map((st) => {
                          const active =
                            styleName.trim().toLowerCase() ===
                            st.name.toLowerCase();
                          return (
                            <button
                              key={`q-st-${st.name}`}
                              type="button"
                              onClick={() => applyStylePreset(st)}
                              className={`h-8 px-3 rounded-lg border text-[11.5px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                                active
                                  ? 'bg-white text-[#111115] border-white'
                                  : 'bg-[#0E0E12] border-white/10 text-white/80 hover:border-white/30'
                              }`}
                            >
                              <span>{st.name}</span>
                              <span
                                className={`text-[10px] tabular-nums ${
                                  active ? 'text-[#3164F4]' : 'text-white/45'
                                }`}
                              >
                                {st.count}x
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* FORMULÁRIO + PREVIEW */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* COLUNA ESQUERDA: FORMULÁRIO COMPLETO */}
              <div
                className={`lg:col-span-7 flex flex-col gap-6 ${
                  activeTab !== 'editor' ? 'hidden lg:flex' : 'flex'
                }`}
              >
                <div className="hidden lg:flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#16161B] border border-white/[0.08] overflow-x-auto no-scrollbar">
                  {[
                    { id: 'sec-audio', label: '01 Áudio MP3' },
                    { id: 'sec-culto', label: '02 Culto & Data' },
                    { id: 'sec-medley', label: '03 Medley & Letras' },
                    { id: 'sec-cards', label: '04 Ministração & Estilo' },
                    { id: 'sec-video', label: '05 Vídeo & Salvar' },
                  ].map((step) => (
                    <a
                      key={step.id}
                      href={`#${step.id}`}
                      className="px-3 py-1.5 rounded-xl font-condensed text-[11px] uppercase tracking-wider font-bold text-white/60 hover:bg-white/[0.08] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      {step.label}
                    </a>
                  ))}
                </div>

                {editingSlug && (
                  <div className="rounded-xl bg-[#6487FF]/15 border border-[#6487FF]/35 px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-sans text-[12px] font-semibold text-white">
                      Editando louvor:{' '}
                      <strong className="text-[#8CA6FF]">
                        {titleText || editingSlug}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={resetFormToNew}
                      className="text-[12px] font-semibold text-[#8CA6FF] hover:underline cursor-pointer"
                    >
                      Cancelar edição
                    </button>
                  </div>
                )}

                {/* 1. ÁUDIO MP3 */}
                <section
                  id="sec-audio"
                  className="scroll-mt-20 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-[#8CA6FF]" />
                      <h2 className="font-condensed text-[14px] uppercase tracking-wider font-bold text-white">
                        01. Áudio MP3 &amp; Duração Real
                      </h2>
                    </div>
                    <span className="font-condensed text-[12px] font-bold text-[#8CA6FF] tabular-nums">
                      Duração:{' '}
                      {audioDurationSec > 0
                        ? formatTime(audioDurationSec)
                        : isAnalyzingAudio
                        ? 'Lendo...'
                        : 'Aguardando MP3'}
                    </span>
                  </div>

                  <div>
                    <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                      Link direto do MP3 (recomendado para manter louvores.json leve)
                    </label>
                    <input
                      type="url"
                      value={audioUrlInput}
                      onChange={(e) => {
                        setAudioUrlInput(e.target.value);
                      }}
                      placeholder="https://seu-servidor.com/louvor.mp3 ou /audio/louvor.mp3"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white placeholder:text-white/30 focus:outline-none focus:border-[#6487FF]"
                    />
                  </div>

                  <label className="relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/15 hover:border-[#6487FF]/70 bg-[#0E0E12] p-4 text-center cursor-pointer transition-colors">
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a"
                      onChange={(e) =>
                        handleAudioFileChange(e.target.files?.[0] || null)
                      }
                      className="sr-only"
                    />
                    <div className="w-10 h-10 rounded-full bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-sans text-[13px] font-semibold text-white">
                        {audioFile
                          ? audioFile.name
                          : 'Ou selecione o MP3 do computador para detectar duração e onda sonora'}
                      </p>
                      <p className="font-sans text-[11px] text-white/45 mt-0.5">
                        {audioFile
                          ? `${(audioFile.size / (1024 * 1024)).toFixed(1)} MB • ${
                              isAnalyzingAudio
                                ? 'Lendo duração e onda sonora...'
                                : audioDurationSec > 0
                                ? `Duração real detectada (${formatTime(audioDurationSec)})`
                                : 'Onda sonora extraída automaticamente'
                            }`
                          : 'Use o arquivo local para medir os tempos e cole o link acima para o backup'}
                      </p>
                    </div>
                  </label>

                  {effectiveAudioSrc && (
                    <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={toggleAudition}
                          className="h-9 px-3.5 rounded-full bg-[#6487FF] text-white font-condensed text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {auditionPlaying ? (
                            <>
                              <Pause className="w-3.5 h-3.5 fill-white" />
                              <span>Pausar guia</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-white" />
                              <span>Ouvir para marcar tempos</span>
                            </>
                          )}
                        </button>
                        <span className="font-condensed text-[12px] font-bold text-white tabular-nums">
                          {formatTime(auditionTime)} /{' '}
                          {formatTime(audioDurationSec)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={audioDurationSec || 1}
                        value={auditionTime}
                        onChange={(e) => {
                          const t = Number(e.target.value);
                          setAuditionTime(t);
                          if (previewAudioRef.current) {
                            previewAudioRef.current.currentTime = t;
                          }
                        }}
                        aria-label="Posição do áudio guia"
                        className="w-full accent-[#6487FF] cursor-pointer"
                      />
                    </div>
                  )}
                </section>

                {/* 2. TÍTULO DO MOMENTO & METADADOS */}
                <section
                  id="sec-culto"
                  className="scroll-mt-20 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-condensed text-[14px] uppercase tracking-wider font-bold text-white">
                      02. Título &amp; Metadados do Culto
                    </h2>
                    <button
                      type="button"
                      onClick={syncTitleFromTracks}
                      className="text-[11px] font-semibold text-[#8CA6FF] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Usar nomes das músicas</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                        Etiqueta do topo
                      </label>
                      <input
                        type="text"
                        value={headerKicker}
                        onChange={(e) => setHeaderKicker(e.target.value)}
                        placeholder="GRAVAÇÃO AO VIVO"
                        className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                        Nome do canal / projeto
                      </label>
                      <input
                        type="text"
                        value={headerBrand}
                        onChange={(e) => setHeaderBrand(e.target.value)}
                        placeholder="REC Music"
                        className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="font-sans text-[12px] font-medium text-white/60">
                        Tipo de culto / Pastor
                      </label>
                      {studioInsights.top3Cults.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {studioInsights.top3Cults.map((c, idx) => (
                            <button
                              key={`inline-cult-${idx}`}
                              type="button"
                              onClick={() => applyCultPreset(c)}
                              className="px-2 py-0.5 rounded-md bg-[#E85D24]/20 hover:bg-[#E85D24]/30 text-[#FF8A5B] font-sans text-[10.5px] font-semibold cursor-pointer"
                            >
                              {c.badgeLabel}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      value={badgeLabel}
                      onChange={(e) => setBadgeLabel(e.target.value)}
                      placeholder="Culto de Avivamento"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                      Título principal (use &quot;+&quot; para separar as músicas)
                    </label>
                    <input
                      type="text"
                      value={titleText}
                      onChange={(e) => setTitleText(e.target.value)}
                      placeholder="TUDO É PERDA + É ELE + PORQUE ELE VIVE"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[14px] font-semibold uppercase text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                        Data do culto / gravação
                      </label>
                      <input
                        type="date"
                        value={activeIsoDate}
                        onChange={(e) => {
                          const iso = e.target.value;
                          setRecordedIsoDate(iso);
                          if (iso) {
                            setCustomRecordedDate(formatPortugueseLongDate(iso));
                          }
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                      />
                      <p className="font-sans text-[11px] text-[#8CA6FF] font-medium mt-1.5 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Cálculo automático hoje: &quot;{computedRelativePreview}
                          &quot;
                        </span>
                      </p>
                    </div>

                    <div>
                      <label className="block font-sans text-[12px] font-medium text-white/60 mb-1">
                        Aparência inicial do player
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0E0E12] border border-white/10 h-11">
                        <button
                          type="button"
                          onClick={() => {
                            setDefaultTheme('light');
                            setPreviewTheme('light');
                          }}
                          className={`rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            defaultTheme === 'light'
                              ? 'bg-white text-[#111115]'
                              : 'text-white/55 hover:text-white'
                          }`}
                        >
                          <Sun className="w-3.5 h-3.5 text-[#E85D24]" />
                          <span>Claro</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDefaultTheme('dark');
                            setPreviewTheme('dark');
                          }}
                          className={`rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            defaultTheme === 'dark'
                              ? 'bg-[#262630] text-white border border-white/15'
                              : 'text-white/55 hover:text-white'
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5 text-[#8CA6FF]" />
                          <span>Escuro</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Ritmo (Começo e Fim para Fila Inteligente) */}
                  <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-3.5 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-condensed text-[12px] font-bold uppercase tracking-wider text-[#FF8A5B] block">
                          Ritmo da Música (Fila Inteligente)
                        </span>
                        <p className="font-sans text-[11px] text-white/50 mt-0.5">
                          Define como este louvor entra e termina para organizar as próximas faixas e transições automaticamente.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#E85D24]/15 border border-[#E85D24]/30 text-[#FF8A5B] font-condensed text-[11px] uppercase tracking-wider font-bold shrink-0">
                        {formatRhythmBadgeLabel({ start: rhythmStart, end: rhythmEnd })}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-sans text-[11.5px] font-medium text-white/65 mb-1.5">
                          Ritmo no começo
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {RHYTHM_LEVEL_OPTIONS.map((opt) => {
                            const active = rhythmStart === opt.value;
                            return (
                              <button
                                key={`rhythm-start-${opt.value}`}
                                type="button"
                                onClick={() => setRhythmStart(opt.value)}
                                title={opt.shortDesc}
                                className={`h-10 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#E85D24] text-white border-[#E85D24]'
                                    : 'bg-[#16161B] border-white/10 text-white/75 hover:border-white/30'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block font-sans text-[11.5px] font-medium text-white/65 mb-1.5">
                          Ritmo no fim
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {RHYTHM_LEVEL_OPTIONS.map((opt) => {
                            const active = rhythmEnd === opt.value;
                            return (
                              <button
                                key={`rhythm-end-${opt.value}`}
                                type="button"
                                onClick={() => setRhythmEnd(opt.value)}
                                title={opt.shortDesc}
                                className={`h-10 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#6487FF] text-white border-[#6487FF]'
                                    : 'bg-[#16161B] border-white/10 text-white/75 hover:border-white/30'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <p className="font-sans text-[11px] text-white/50">
                      {rhythmStart === rhythmEnd
                        ? `Ritmo contínuo: será agrupado entre os louvores de nível ${formatRhythmLevelLabel(rhythmStart)}.`
                        : `Faixa de transição: entrará na passagem de ${formatRhythmLevelLabel(rhythmStart)} para ${formatRhythmLevelLabel(rhythmEnd)}.`}
                    </p>
                  </div>
                </section>

                {/* 3. ORDEM DO MEDLEY */}
                <section
                  id="sec-medley"
                  className="scroll-mt-20 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-condensed text-[14px] uppercase tracking-wider font-bold text-white">
                      03. Ordem do Medley ({tracks.length}{' '}
                      {tracks.length === 1 ? 'música' : 'músicas'})
                    </h2>
                    <button
                      type="button"
                      onClick={addTrack}
                      className="h-9 px-3 rounded-full bg-[#6487FF]/15 text-[#8CA6FF] hover:bg-[#6487FF]/25 font-condensed text-[12px] uppercase tracking-wider font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Adicionar</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-4">
                    {tracks.map((track, idx) => (
                      <div
                        key={track.id}
                        className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-3.5 flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-condensed text-[12px] font-bold uppercase tracking-wider text-[#8CA6FF] tabular-nums">
                            Faixa {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveTrack(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Mover para cima"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveTrack(idx, 1)}
                              disabled={idx === tracks.length - 1}
                              aria-label="Mover para baixo"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTrack(track.id)}
                              disabled={tracks.length <= 1}
                              aria-label="Remover música"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-red-400 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-white/55 mb-1">
                              Nome da música
                            </label>
                            <input
                              type="text"
                              value={track.title}
                              onChange={(e) =>
                                updateTrack(track.id, { title: e.target.value })
                              }
                              placeholder="Ex: Tudo é Perda"
                              className="w-full h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] font-medium text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-white/55 mb-1">
                              Artista / Ministério
                            </label>
                            <input
                              type="text"
                              value={track.artist}
                              onChange={(e) =>
                                updateTrack(track.id, { artist: e.target.value })
                              }
                              placeholder="Ex: Ministério Zoe"
                              className="w-full h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] text-white"
                            />
                            {studioInsights.topArtists.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {studioInsights.topArtists
                                  .slice(0, 4)
                                  .map((art) => (
                                    <button
                                      key={`art-${track.id}-${art.name}`}
                                      type="button"
                                      onClick={() =>
                                        updateTrack(track.id, {
                                          artist: art.name,
                                        })
                                      }
                                      className="px-2 py-0.5 rounded bg-[#16161B] border border-white/10 hover:border-[#6487FF] text-[10px] font-medium text-white/65 hover:text-white cursor-pointer truncate max-w-[130px]"
                                    >
                                      {art.name}
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-medium text-white/55">
                                Início (MM:SS)
                              </label>
                              {effectiveAudioSrc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      startTimeStr: formatTime(auditionTime),
                                    })
                                  }
                                  className="text-[10px] font-semibold text-[#8CA6FF] hover:underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>Marcar</span>
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={track.startTimeStr}
                              onChange={(e) =>
                                updateTrack(track.id, {
                                  startTimeStr: e.target.value,
                                })
                              }
                              placeholder="00:00"
                              className="w-full h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] text-white tabular-nums"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-medium text-white/55">
                                Fim (MM:SS)
                              </label>
                              {effectiveAudioSrc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      endTimeStr: formatTime(auditionTime),
                                    })
                                  }
                                  className="text-[10px] font-semibold text-[#8CA6FF] hover:underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>Marcar</span>
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={track.endTimeStr}
                              onChange={(e) =>
                                updateTrack(track.id, {
                                  endTimeStr: e.target.value,
                                })
                              }
                              placeholder="03:36"
                              className="w-full h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] text-white tabular-nums"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-white/55 mb-1">
                            Letra da música (visível em &quot;Ver letra&quot; e Modo TV)
                          </label>
                          <textarea
                            rows={3}
                            value={track.lyricsText}
                            onChange={(e) =>
                              updateTrack(track.id, {
                                lyricsText: e.target.value,
                              })
                            }
                            placeholder="Cole aqui o trecho ou letra completa..."
                            className="w-full p-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white leading-relaxed"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 4. CARDS QUADRADOS */}
                <section
                  id="sec-cards"
                  className="scroll-mt-20 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-5"
                >
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#8CA6FF]" />
                    <h2 className="font-condensed text-[14px] uppercase tracking-wider font-bold text-white">
                      04. Cards de Fotos (Ministração &amp; Estilo)
                    </h2>
                  </div>

                  {/* Card 1 */}
                  <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-3.5 flex flex-col gap-3">
                    <span className="font-condensed text-[12px] font-bold uppercase tracking-wider text-[#FF8A5B]">
                      Quadrado 1 — Cantor / Ministração (capa na Home)
                    </span>
                    {studioInsights.top3Ministries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-white/50">
                          Mais frequentes:
                        </span>
                        {studioInsights.top3Ministries.map((m) => {
                          const active =
                            ministryName.trim().toLowerCase() ===
                            m.name.toLowerCase();
                          return (
                            <button
                              key={`card-min-${m.name}`}
                              type="button"
                              onClick={() => applyMinistryPreset(m)}
                              className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#6487FF] text-white border-[#6487FF]'
                                  : 'bg-[#16161B] border-white/10 text-white/80 hover:border-white/30'
                              }`}
                            >
                              <span>{m.name}</span>
                              <span
                                className={`text-[10px] tabular-nums ${
                                  active ? 'text-white/85' : 'text-white/45'
                                }`}
                              >
                                {m.count}x
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={ministryKicker}
                        onChange={(e) => setMinistryKicker(e.target.value)}
                        placeholder="MINISTRAÇÃO"
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                      />
                      <input
                        type="text"
                        value={ministryName}
                        onChange={(e) => setMinistryName(e.target.value)}
                        placeholder="Nome do ministro"
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] font-medium text-white"
                      />
                      <input
                        type="text"
                        value={ministryRole}
                        onChange={(e) => setMinistryRole(e.target.value)}
                        placeholder="Voz & Teclado"
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] text-white"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <label className="h-10 px-3.5 rounded-lg bg-[#16161B] border border-white/10 text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#6487FF] shrink-0">
                        <Upload className="w-3.5 h-3.5 text-[#8CA6FF]" />
                        <span>
                          {ministryFile ? ministryFile.name : 'Enviar foto'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleImageUpload(
                              e.target.files?.[0] || null,
                              setMinistryFile,
                              ministryPreviewUrl,
                              setMinistryPreviewUrl
                            )
                          }
                          className="sr-only"
                        />
                      </label>
                      <input
                        type="url"
                        value={ministryImageUrl}
                        onChange={(e) => setMinistryImageUrl(e.target.value)}
                        placeholder="Link da foto do cantor..."
                        className="flex-1 h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={ministryBio}
                      onChange={(e) => setMinistryBio(e.target.value)}
                      placeholder="Descrição exibida ao tocar no card..."
                      className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                    />
                  </div>

                  {/* Card 2 */}
                  <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-3.5 flex flex-col gap-3">
                    <span className="font-condensed text-[12px] font-bold uppercase tracking-wider text-[#8CA6FF]">
                      Quadrado 2 — Estilo &amp; Raiz (categoria na Home)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {STYLE_PRESETS.map((preset) => {
                        const active =
                          styleName.trim().toLowerCase() ===
                          preset.value.toLowerCase();
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => setStyleName(preset.value)}
                            className={`h-8 px-3 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-white text-[#111115]'
                                : 'bg-[#16161B] border border-white/10 text-white/80 hover:border-white/30'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={styleKicker}
                        onChange={(e) => setStyleKicker(e.target.value)}
                        placeholder="ESTILO & RAIZ"
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                      />
                      <input
                        type="text"
                        value={styleName}
                        onChange={(e) => setStyleName(e.target.value)}
                        placeholder="Ex: Contemporâneo, Clássico..."
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] font-medium text-white"
                      />
                      <input
                        type="text"
                        value={styleSubtitle}
                        onChange={(e) => setStyleSubtitle(e.target.value)}
                        placeholder="Adoração Congregacional"
                        className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[13px] text-white"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <label className="h-10 px-3.5 rounded-lg bg-[#16161B] border border-white/10 text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#6487FF] shrink-0">
                        <Upload className="w-3.5 h-3.5 text-[#8CA6FF]" />
                        <span>{styleFile ? styleFile.name : 'Enviar foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleImageUpload(
                              e.target.files?.[0] || null,
                              setStyleFile,
                              stylePreviewUrl,
                              setStylePreviewUrl
                            )
                          }
                          className="sr-only"
                        />
                      </label>
                      <input
                        type="url"
                        value={styleImageUrl}
                        onChange={(e) => setStyleImageUrl(e.target.value)}
                        placeholder="Link da foto de estilo..."
                        className="flex-1 h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={styleDescription}
                      onChange={(e) => setStyleDescription(e.target.value)}
                      placeholder="Descrição exibida ao tocar no card..."
                      className="h-10 px-3 rounded-lg bg-[#16161B] border border-white/10 text-[12px] text-white"
                    />
                  </div>
                </section>

                {/* 5. CULTO EM VÍDEO */}
                <section
                  id="sec-video"
                  className="scroll-mt-20 rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-[#FF8A5B]" />
                      <h2 className="font-condensed text-[14px] uppercase tracking-wider font-bold text-white">
                        05. Transmissão / Culto em Vídeo (16:9)
                      </h2>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[12px] font-medium text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={videoEnabled}
                        onChange={(e) => setVideoEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#6487FF]"
                      />
                      <span>Exibir bloco</span>
                    </label>
                  </div>

                  {videoEnabled && (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={videoTitle}
                          onChange={(e) => setVideoTitle(e.target.value)}
                          placeholder="Culto em Vídeo"
                          className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                        />
                        <input
                          type="text"
                          value={videoSubtitle}
                          onChange={(e) => setVideoSubtitle(e.target.value)}
                          placeholder="Disponível no canal oficial"
                          className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[13px] text-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={videoBadge}
                          onChange={(e) => setVideoBadge(e.target.value)}
                          placeholder="TRANSMISSÃO AO VIVO"
                          className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                        />
                        <input
                          type="text"
                          value={videoCtaText}
                          onChange={(e) => setVideoCtaText(e.target.value)}
                          placeholder="Ir direto para o momento do louvor"
                          className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                        />
                        <input
                          type="text"
                          value={videoTimestampLabel}
                          onChange={(e) =>
                            setVideoTimestampLabel(e.target.value)
                          }
                          placeholder="Início em 24:15"
                          className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                        />
                      </div>

                      <input
                        type="url"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="Link do vídeo no YouTube (opcional)"
                        className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                      />

                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <label className="h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#6487FF] shrink-0">
                          <Upload className="w-3.5 h-3.5 text-[#8CA6FF]" />
                          <span>
                            {videoThumbFile
                              ? videoThumbFile.name
                              : 'Capa do vídeo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(
                                e.target.files?.[0] || null,
                                setVideoThumbFile,
                                videoThumbPreviewUrl,
                                setVideoThumbPreviewUrl
                              )
                            }
                            className="sr-only"
                          />
                        </label>
                        <input
                          type="url"
                          value={videoThumbUrl}
                          onChange={(e) => setVideoThumbUrl(e.target.value)}
                          placeholder="Link da capa 16:9..."
                          className="flex-1 h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                        />
                      </div>

                      <input
                        type="text"
                        value={videoNotes}
                        onChange={(e) => setVideoNotes(e.target.value)}
                        placeholder="Observações exibidas ao clicar no vídeo..."
                        className="h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/10 text-[12px] text-white"
                      />
                    </div>
                  )}
                </section>

                {publishError && (
                  <div className="rounded-xl bg-red-500/10 border border-red-400/30 px-4 py-3 text-[13px] text-red-200 font-medium">
                    {publishError}
                  </div>
                )}

                {/* AÇÕES PRINCIPAIS: SALVAR NO ACERVO + EXPORTAR */}
                <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleSaveToCatalog()}
                      disabled={isSavingCatalog}
                      className="h-12 px-5 rounded-full bg-[#6487FF] hover:opacity-95 text-white font-condensed text-[13px] uppercase tracking-wider font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {isSavingCatalog
                          ? 'Salvando...'
                          : editingSlug
                          ? 'Atualizar Louvor no Acervo'
                          : 'Adicionar Louvor ao Acervo'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportBackupJson}
                      className="h-12 px-5 rounded-full bg-white text-[#111115] font-condensed text-[13px] uppercase tracking-wider font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <FileJson className="w-4 h-4 text-[#3164F4]" />
                      <span>Exportar Backup louvores.json</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
                    <label className="flex items-center gap-2 text-white/60 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={embedAssetsInHtml}
                        onChange={(e) =>
                          setEmbedAssetsInHtml(e.target.checked)
                        }
                        className="w-4 h-4 accent-[#6487FF]"
                      />
                      <span>
                        Embutir mídias ao baixar `.html` individual (opcional)
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={handleDownloadHtml}
                      disabled={isExportingHtml}
                      className="text-[#8CA6FF] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {isExportingHtml ? 'Gerando...' : 'Baixar .HTML avulso'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* COLUNA DIREITA: PREVIEW AO VIVO + CÓDIGO HTML/JSON */}
              <div
                className={`lg:col-span-5 lg:sticky lg:top-6 flex flex-col gap-5 ${
                  activeTab === 'editor' ? 'hidden lg:flex' : 'flex'
                }`}
              >
                <div
                  className={`${
                    activeTab === 'html' ? 'hidden lg:flex' : 'flex'
                  } flex-col gap-2.5`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-condensed text-[12px] uppercase tracking-widest text-[#8CA6FF] font-bold">
                      PRÉ-VISUALIZAÇÃO INTERATIVA
                    </span>
                    <span className="font-sans text-[11px] text-white/50">
                      Tema: {previewTheme === 'dark' ? 'Escuro' : 'Claro'}
                    </span>
                  </div>

                  <div
                    className={`w-full max-w-[400px] mx-auto lg:max-w-none h-[640px] rounded-[2rem] border-[6px] border-white/15 overflow-y-auto overflow-x-hidden shadow-2xl ${
                      previewTheme === 'dark'
                        ? 'bg-[#0F0D0C] text-[#F5F1ED]'
                        : 'bg-[#F8F5F2] text-[#1A1817]'
                    }`}
                  >
                    <WorshipPlayerShell
                      session={builtSession}
                      previewMode
                      forcedTheme={previewTheme}
                      onPreviewThemeChange={setPreviewTheme}
                    />
                  </div>
                </div>

                <div
                  className={`${
                    activeTab === 'preview' ? 'hidden lg:flex' : 'flex'
                  } rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 flex-col gap-3`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-[#8CA6FF]" />
                      <span className="font-condensed text-[13px] uppercase tracking-wider font-bold text-white">
                        Exportação Avulsa (.html)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyHtml}
                        className="h-8 px-3 rounded-full bg-[#0E0E12] border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer hover:bg-white/[0.06]"
                      >
                        {copiedHtml ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#8CA6FF]" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadHtml}
                        className="h-8 px-3 rounded-full bg-white text-[#111115] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar .html</span>
                      </button>
                    </div>
                  </div>

                  <pre className="w-full h-44 overflow-auto rounded-xl bg-[#09090B] border border-white/[0.06] text-[#E4E4E7] p-3 text-[11px] font-mono leading-relaxed">
                    {generatedHtmlPreview.slice(0, 4500)}
                    {generatedHtmlPreview.length > 4500
                      ? '\n\n<!-- ... documento HTML completo pronto para download ... -->'
                      : ''}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* POPUP FLUTUANTE PERSISTENTE PARA ATUALIZAÇÃO DIRETA NO GITHUB */}
      {(hasPendingGithubSync || githubSyncNotice) && (
        <div className="fixed bottom-4 left-4 right-4 lg:left-24 xl:left-64 z-50 flex justify-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#16161B]/95 backdrop-blur-xl border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.65)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  githubSyncNotice?.kind === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : githubSyncNotice?.kind === 'error' ||
                      githubSyncNotice?.kind === 'needs-token'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-[#E85D24]/20 text-[#FF8A5B]'
                }`}
              >
                <CloudUpload className="w-4 h-4" />
              </div>

              <div className="min-w-0">
                <p className="font-sans text-[13px] font-bold text-white leading-tight">
                  {githubSyncNotice
                    ? githubSyncNotice.kind === 'success'
                      ? 'Sincronizado com o GitHub'
                      : 'Atenção na atualização'
                    : 'Alterações pendentes no catálogo'}
                </p>
                <p className="font-sans text-[11.5px] text-white/65 truncate mt-0.5">
                  {githubSyncNotice
                    ? githubSyncNotice.text
                    : `Deseja atualizar agora todas as informações (${catalogSessions.length} louvores) no GitHub?`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 justify-end">
              <button
                type="button"
                onClick={handleExportBackupJson}
                title="Baixar arquivo louvores.json"
                className="h-9 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/75 hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-[#8CA6FF]" />
                <span>Salvar .json</span>
              </button>

              {hasPendingGithubSync && (
                <button
                  type="button"
                  disabled={isSyncingGithub}
                  onClick={() => void handleSyncToGithub()}
                  className="h-9 px-4 rounded-full bg-[#E85D24] hover:bg-[#D94E18] disabled:opacity-60 text-white text-[12px] font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>
                    {isSyncingGithub
                      ? 'Enviando...'
                      : 'Atualizar no sistema'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setHasPendingGithubSync(false);
                  setGithubSyncNotice(null);
                }}
                aria-label="Dispensar aviso"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-white/60 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
