'use client';

import { useState, useMemo, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  Music,
  Waves,
  ListMusic,
  Calendar,
  Type,
  Mic2,
  Disc3,
  Video,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crop,
  Sparkles,
  Sun,
  Moon,
  Eye,
  X,
  Check,
  Monitor,
  Smartphone,
  Clock,
  ArrowLeft,
  Save,
  CloudUpload,
  FileJson,
} from 'lucide-react';
import {
  WorshipSession,
  MedleyTrack,
  PlayerThemeMode,
  WorshipRhythmLevel,
  WorshipCoverCrops,
  RHYTHM_LEVEL_OPTIONS,
  STYLE_PRESETS,
  WORSHIP_SESSION,
  formatTime,
  formatBrandName,
  slugify,
  toIsoDateString,
  formatPortugueseLongDate,
  computeRelativeDateLabel,
  resolveSessionRhythm,
  getCoverCropStyle,
} from '@/lib/worship-data';
import WorshipPlayerShell from './WorshipPlayerShell';
import WaveformSplitEditor, { SplitTrackBoundary } from './WaveformSplitEditor';
import CoverCropEditorModal from './CoverCropEditorModal';
import type { CrmDashboardPayload } from './AdminCrmOverview';

interface NewWorshipManagerProps {
  catalogSessions: WorshipSession[];
  crmData: CrmDashboardPayload | null;
  onSaveCatalogList: (
    nextList: WorshipSession[],
    options?: { countAsEdit?: boolean }
  ) => Promise<void>;
  hasPendingGithubSync: boolean;
  pendingChangesCount: number;
  isSyncingGithub: boolean;
  githubSyncNotice: {
    kind: 'success' | 'error' | 'needs-token';
    text: string;
  } | null;
  onRegisterToGithub: () => Promise<void>;
  onDismissGithubNotice: () => void;
  onExportJson: () => void;
}

interface WizardTrack {
  id: string;
  title: string;
  artist: string;
  startSec: number;
  endSec: number;
  lyricsText: string;
}

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

const WIZARD_STEPS: { step: WizardStep; label: string; short: string }[] = [
  { step: 1, label: 'Áudio', short: 'Áudio' },
  { step: 2, label: 'Ondas', short: 'Ondas' },
  { step: 3, label: 'Músicas', short: 'Músicas' },
  { step: 4, label: 'Culto & Ritmo', short: 'Culto' },
  { step: 5, label: 'Título', short: 'Título' },
  { step: 6, label: 'Cantor & Capa', short: 'Cantor' },
  { step: 7, label: 'Compositor & Estilo', short: 'Estilo' },
  { step: 8, label: 'Transmissão', short: 'Vídeo' },
  { step: 9, label: 'Confirmar', short: 'Finalizar' },
];

const SAFE_RASTER_DATA_IMAGE_REGEX =
  /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  if (SAFE_RASTER_DATA_IMAGE_REGEX.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseYoutubeTimestampSeconds(rawUrl: string): number | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const tParam =
      parsed.searchParams.get('t') ||
      parsed.searchParams.get('start') ||
      (parsed.hash.startsWith('#t=') ? parsed.hash.slice(3) : '');

    if (!tParam) return null;
    if (/^\d+$/.test(tParam)) {
      return Number(tParam);
    }

    const regex = /(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i;
    const match = tParam.match(regex);
    if (!match) return null;
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : null;
  } catch {
    const inlineMatch = trimmed.match(/[?&#](?:t|start)=(\d+)s?/i);
    if (inlineMatch) {
      return Number(inlineMatch[1]);
    }
    return null;
  }
}

const emptySubscribe = () => () => {};

function formatLongTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildDraftSignature(fields: {
  audioUrl: string;
  durationSec: number;
  splitPointsSec: number[];
  tracks: WizardTrack[];
  badgeLabel: string;
  recordedIsoDate: string;
  customRecordedDate: string;
  rhythmStart: WorshipRhythmLevel;
  rhythmEnd: WorshipRhythmLevel;
  titleText: string;
  ministryName: string;
  ministryRole: string;
  ministryImageUrl: string;
  ministryBio: string;
  coverCrops: WorshipCoverCrops | undefined;
  styleName: string;
  styleSubtitle: string;
  styleImageUrl: string;
  styleDescription: string;
  videoEnabled: boolean;
  videoUrl: string;
  videoTimestampLabel: string;
  videoTitle: string;
  videoSubtitle: string;
  videoThumbUrl: string;
  videoNotes: string;
  previewTheme: PlayerThemeMode;
}): string {
  return JSON.stringify(fields);
}

export default function NewWorshipManager({
  catalogSessions,
  crmData,
  onSaveCatalogList,
  hasPendingGithubSync,
  pendingChangesCount,
  isSyncingGithub,
  githubSyncNotice,
  onRegisterToGithub,
  onDismissGithubNotice,
  onExportJson,
}: NewWorshipManagerProps) {
  const [viewMode, setViewMode] = useState<'catalog' | 'wizard'>('catalog');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  // Wizard state
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [step, setStep] = useState<WizardStep>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<WizardStep>(1);
  const [previewTheme, setPreviewTheme] = useState<PlayerThemeMode>('light');
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [localSaveNotice, setLocalSaveNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [savedDraftSignature, setSavedDraftSignature] = useState<string>('');

  // Step 1 & 2: Audio URL + Waveform Split Points
  const [audioUrl, setAudioUrl] = useState('');
  const [durationSec, setDurationSec] = useState<number>(0);
  const [splitPointsSec, setSplitPointsSec] = useState<number[]>([]);

  // Step 3: Medley tracks
  const [tracks, setTracks] = useState<WizardTrack[]>([
    {
      id: 'nw-tr-1',
      title: '',
      artist: '',
      startSec: 0,
      endSec: 180,
      lyricsText: '',
    },
  ]);

  // Step 4: Culto, Date, Rhythm
  const [badgeLabel, setBadgeLabel] = useState('Culto de Avivamento');
  const [recordedIsoDate, setRecordedIsoDate] = useState(() => toIsoDateString(new Date()));
  const [customRecordedDate, setCustomRecordedDate] = useState('');
  const [rhythmStart, setRhythmStart] = useState<WorshipRhythmLevel>('medio');
  const [rhythmEnd, setRhythmEnd] = useState<WorshipRhythmLevel>('medio');

  // Step 5: Main Title
  const [titleText, setTitleText] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);

  // Step 6: Singer & Cover + 3-format Crop
  const [ministryName, setMinistryName] = useState('');
  const [ministryRole, setMinistryRole] = useState('Voz & Ministração');
  const [ministryImageUrl, setMinistryImageUrl] = useState(WORSHIP_SESSION.ministry.imageUrl);
  const [ministryBio, setMinistryBio] = useState(
    'Condução de louvor gravada ao vivo com ministração congregacional.'
  );
  const [coverCrops, setCoverCrops] = useState<WorshipCoverCrops | undefined>(undefined);

  // Step 7: Composer / Style & Album Cover
  const [styleName, setStyleName] = useState('Contemporâneo');
  const [styleSubtitle, setStyleSubtitle] = useState('');
  const [styleSubtitleTouched, setStyleSubtitleTouched] = useState(false);
  const [styleImageUrl, setStyleImageUrl] = useState(WORSHIP_SESSION.styleCategory.imageUrl);
  const [styleImageTouched, setStyleImageTouched] = useState(false);
  const [styleDescription, setStyleDescription] = useState(
    'Medley contínuo com transições ao vivo e adoração congregacional.'
  );

  // Step 8: YouTube Live Broadcast
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTimestampLabel, setVideoTimestampLabel] = useState('Início em 00:00');
  const [videoTitle, setVideoTitle] = useState('Culto em Vídeo');
  const [videoSubtitle, setVideoSubtitle] = useState('Canal Oficial');
  const [videoThumbUrl, setVideoThumbUrl] = useState('');
  const [videoNotes, setVideoNotes] = useState(
    'Registro integral do momento de adoração na transmissão ao vivo.'
  );
  const [parsedYtSeconds, setParsedYtSeconds] = useState<number | null>(null);

  const browserTodayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );

  const currentDraftSignature = useMemo(
    () =>
      buildDraftSignature({
        audioUrl,
        durationSec,
        splitPointsSec,
        tracks,
        badgeLabel,
        recordedIsoDate,
        customRecordedDate,
        rhythmStart,
        rhythmEnd,
        titleText,
        ministryName,
        ministryRole,
        ministryImageUrl,
        ministryBio,
        coverCrops,
        styleName,
        styleSubtitle,
        styleImageUrl,
        styleDescription,
        videoEnabled,
        videoUrl,
        videoTimestampLabel,
        videoTitle,
        videoSubtitle,
        videoThumbUrl,
        videoNotes,
        previewTheme,
      }),
    [
      audioUrl,
      badgeLabel,
      coverCrops,
      customRecordedDate,
      durationSec,
      ministryBio,
      ministryImageUrl,
      ministryName,
      ministryRole,
      previewTheme,
      recordedIsoDate,
      rhythmEnd,
      rhythmStart,
      splitPointsSec,
      styleDescription,
      styleImageUrl,
      styleName,
      styleSubtitle,
      titleText,
      tracks,
      videoEnabled,
      videoNotes,
      videoSubtitle,
      videoThumbUrl,
      videoTimestampLabel,
      videoTitle,
      videoUrl,
    ]
  );

  const isDirty =
    viewMode === 'wizard' &&
    savedDraftSignature !== '' &&
    currentDraftSignature !== savedDraftSignature;

  // Derived catalog helpers
  const catalogInsights = useMemo(() => {
    const cultCountMap = new Map<string, number>();
    const singerMap = new Map<
      string,
      {
        name: string;
        role: string;
        imageUrl: string;
        bio: string;
        count: number;
      }
    >();
    const songAuthorMap = new Map<string, { title: string; artist: string }>();
    const composerAlbumMap = new Map<
      string,
      { label: string; imageUrl: string; styleName: string }
    >();
    const distinctAlbumCovers: {
      label: string;
      imageUrl: string;
      styleName: string;
    }[] = [];
    const seenAlbums = new Set<string>();
    const distinctThumbnails: { url: string; label: string; date: string }[] = [];
    const seenThumbs = new Set<string>();

    for (const s of catalogSessions) {
      const b = (s.badgeLabel || '').trim();
      if (b) {
        cultCountMap.set(b, (cultCountMap.get(b) || 0) + 1);
      }

      const mName = (s.ministry?.name || '').trim();
      if (mName) {
        const key = mName.toLowerCase();
        const existing = singerMap.get(key);
        if (existing) {
          existing.count += 1;
          if (!existing.imageUrl && s.ministry?.imageUrl) {
            existing.imageUrl = s.ministry.imageUrl;
          }
        } else {
          singerMap.set(key, {
            name: mName,
            role: s.ministry?.role || 'Voz & Ministração',
            imageUrl: s.ministry?.imageUrl || '',
            bio: s.ministry?.bio || '',
            count: 1,
          });
        }
      }

      const albImg = (s.styleCategory?.imageUrl || '').trim();
      if (albImg && isSafeMediaUrl(albImg)) {
        const firstTrack = s.tracks?.[0];
        const albumEntry = {
          label: firstTrack?.artist || s.styleCategory?.subtitle || s.titleParts[0] || 'Álbum',
          imageUrl: albImg,
          styleName: s.styleCategory?.name || 'Contemporâneo',
        };
        if (firstTrack?.title && !composerAlbumMap.has(`song:${firstTrack.title.trim().toLowerCase()}`)) {
          composerAlbumMap.set(`song:${firstTrack.title.trim().toLowerCase()}`, albumEntry);
        }
        if (firstTrack?.artist && !composerAlbumMap.has(`artist:${firstTrack.artist.trim().toLowerCase()}`)) {
          composerAlbumMap.set(`artist:${firstTrack.artist.trim().toLowerCase()}`, albumEntry);
        }
        if (
          s.styleCategory?.subtitle &&
          !composerAlbumMap.has(`artist:${s.styleCategory.subtitle.trim().toLowerCase()}`)
        ) {
          composerAlbumMap.set(
            `artist:${s.styleCategory.subtitle.trim().toLowerCase()}`,
            albumEntry
          );
        }
        if (!seenAlbums.has(albImg) && distinctAlbumCovers.length < 12) {
          seenAlbums.add(albImg);
          distinctAlbumCovers.push(albumEntry);
        }
      }

      for (const tr of s.tracks || []) {
        const tTitle = (tr.title || '').trim();
        const tArtist = (tr.artist || '').trim();
        const tLyrics = Array.isArray(tr.lyrics)
          ? tr.lyrics.join('\n').trim()
          : '';
        if (!tTitle) continue;
        const key = tTitle.toLowerCase();
        const existing = songAuthorMap.get(key) as
          | { title: string; artist: string; lyrics: string }
          | undefined;
        if (!existing) {
          songAuthorMap.set(key, {
            title: tTitle,
            artist: tArtist,
            lyrics: tLyrics,
          } as { title: string; artist: string });
        } else {
          if (!existing.artist && tArtist) existing.artist = tArtist;
          if (!existing.lyrics && tLyrics) existing.lyrics = tLyrics;
        }
      }

      const thumb = (s.videoBroadcast?.thumbnailUrl || '').trim();
      if (thumb && !seenThumbs.has(thumb) && distinctThumbnails.length < 10) {
        seenThumbs.add(thumb);
        distinctThumbnails.push({
          url: thumb,
          label: s.badgeLabel || 'Culto',
          date: s.recordedDate || '',
        });
      }
    }

    const allCults = Array.from(cultCountMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));

    const allSingers = Array.from(singerMap.values()).sort(
      (a, b) => b.count - a.count
    );

    return {
      allCults,
      allSingers,
      songAuthorMap,
      composerAlbumMap,
      distinctAlbumCovers,
      last10Thumbnails: distinctThumbnails,
    };
  }, [catalogSessions]);

  const matchedSameDaySession = useMemo(() => {
    if (!recordedIsoDate || !badgeLabel.trim()) return null;
    const normBadge = badgeLabel.trim().toLowerCase();
    return (
      catalogSessions.find(
        (s) =>
          s.slug !== editingSlug &&
          s.recordedIsoDate === recordedIsoDate &&
          (s.badgeLabel || '').trim().toLowerCase() === normBadge &&
          Boolean(s.videoBroadcast?.thumbnailUrl?.trim())
      ) || null
    );
  }, [badgeLabel, catalogSessions, editingSlug, recordedIsoDate]);

  const autoThumbMatchNotice = matchedSameDaySession
    ? `Thumbnail sugerida automaticamente de "${matchedSameDaySession.titleParts[0]}" (${matchedSameDaySession.badgeLabel} · ${matchedSameDaySession.recordedDate}).`
    : null;

  // Reset wizard for New Worship
  const startNewWorship = () => {
    const today = toIsoDateString(new Date());
    const initialBadge = catalogInsights.allCults[0]?.name || 'Culto de Avivamento';
    const initialDateLabel = formatPortugueseLongDate(today);
    const initialTracks: WizardTrack[] = [
      {
        id: `nw-tr-${Date.now()}-1`,
        title: '',
        artist: '',
        startSec: 0,
        endSec: 180,
        lyricsText: '',
      },
    ];
    const defaultMinImg = WORSHIP_SESSION.ministry.imageUrl;
    const defaultStyleImg = WORSHIP_SESSION.styleCategory.imageUrl;
    const defaultStyleDesc =
      'Medley contínuo com transições ao vivo e adoração congregacional.';
    const defaultMinBio =
      'Condução de louvor gravada ao vivo com ministração congregacional.';
    const defaultVideoNotes =
      'Registro integral do momento de adoração na transmissão ao vivo.';

    setEditingSlug(null);
    setStep(1);
    setMaxUnlockedStep(1);
    setWizardError(null);
    setLocalSaveNotice(null);
    setConfirmModalOpen(false);
    setAudioUrl('');
    setDurationSec(0);
    setSplitPointsSec([]);
    setTracks(initialTracks);
    setBadgeLabel(initialBadge);
    setRecordedIsoDate(today);
    setCustomRecordedDate(initialDateLabel);
    setRhythmStart('medio');
    setRhythmEnd('medio');
    setTitleText('');
    setTitleTouched(false);
    setMinistryName('');
    setMinistryRole('Voz & Ministração');
    setMinistryImageUrl(defaultMinImg);
    setMinistryBio(defaultMinBio);
    setCoverCrops(undefined);
    setStyleName('Contemporâneo');
    setStyleSubtitle('');
    setStyleSubtitleTouched(false);
    setStyleImageUrl(defaultStyleImg);
    setStyleImageTouched(false);
    setStyleDescription(defaultStyleDesc);
    setVideoEnabled(true);
    setVideoUrl('');
    setVideoTimestampLabel('Início em 00:00');
    setVideoTitle('Culto em Vídeo');
    setVideoSubtitle('Canal Oficial');
    setVideoThumbUrl('');
    setVideoNotes(defaultVideoNotes);
    setParsedYtSeconds(null);
    setPreviewTheme('light');

    setSavedDraftSignature(
      buildDraftSignature({
        audioUrl: '',
        durationSec: 0,
        splitPointsSec: [],
        tracks: initialTracks,
        badgeLabel: initialBadge,
        recordedIsoDate: today,
        customRecordedDate: initialDateLabel,
        rhythmStart: 'medio',
        rhythmEnd: 'medio',
        titleText: '',
        ministryName: '',
        ministryRole: 'Voz & Ministração',
        ministryImageUrl: defaultMinImg,
        ministryBio: defaultMinBio,
        coverCrops: undefined,
        styleName: 'Contemporâneo',
        styleSubtitle: '',
        styleImageUrl: defaultStyleImg,
        styleDescription: defaultStyleDesc,
        videoEnabled: true,
        videoUrl: '',
        videoTimestampLabel: 'Início em 00:00',
        videoTitle: 'Culto em Vídeo',
        videoSubtitle: 'Canal Oficial',
        videoThumbUrl: '',
        videoNotes: defaultVideoNotes,
        previewTheme: 'light',
      })
    );

    setViewMode('wizard');
  };

  // Load existing worship into creative step editor preserving all fields faithfully
  const startEditingWorship = (session: WorshipSession) => {
    const existingSplits: number[] = [];
    if (session.tracks.length > 1) {
      for (let i = 0; i < session.tracks.length - 1; i++) {
        const end = session.tracks[i].endSec;
        if (end > 2) existingSplits.push(end);
      }
    }

    const mappedTracks: WizardTrack[] =
      session.tracks.length > 0
        ? session.tracks.map((tr, i) => ({
            id: tr.id || `edit-${session.slug}-${i}`,
            title: tr.title || '',
            artist: tr.artist || '',
            startSec: tr.startSec || 0,
            endSec: tr.endSec || 0,
            lyricsText: Array.isArray(tr.lyrics) ? tr.lyrics.join('\n') : '',
          }))
        : [
            {
              id: `edit-${session.slug}-1`,
              title: '',
              artist: '',
              startSec: 0,
              endSec: session.defaultDurationSec || 180,
              lyricsText: '',
            },
          ];

    const rhythm = resolveSessionRhythm(session);
    const nextAudio = session.audioSrc || '';
    const nextDur = session.defaultDurationSec || 0;
    const nextBadge = session.badgeLabel || 'Culto de Avivamento';
    const nextIso = session.recordedIsoDate || toIsoDateString(new Date());
    const nextDateText = session.recordedDate || '';
    const nextTitle = session.titleParts.join(' + ');
    const nextMinName = session.ministry?.name || '';
    const nextMinRole = session.ministry?.role || 'Voz & Ministração';
    const nextMinImg =
      session.ministry?.imageUrl || WORSHIP_SESSION.ministry.imageUrl;
    const nextMinBio = session.ministry?.bio || '';
    const nextCrops = session.coverCrops;
    const nextStyleName = session.styleCategory?.name || 'Contemporâneo';
    const nextStyleSub = session.styleCategory?.subtitle || '';
    const nextStyleImg =
      session.styleCategory?.imageUrl || WORSHIP_SESSION.styleCategory.imageUrl;
    const nextStyleDesc = session.styleCategory?.description || '';
    const nextVideoEnabled = session.videoBroadcast?.enabled !== false;
    const nextVideoUrl = session.videoBroadcast?.videoUrl || '';
    const nextVideoTs = session.videoBroadcast?.timestampLabel || 'Início em 00:00';
    const nextVideoTitle = session.videoBroadcast?.title || 'Culto em Vídeo';
    const nextVideoSub = session.videoBroadcast?.subtitle || 'Canal Oficial';
    const nextVideoThumb = session.videoBroadcast?.thumbnailUrl || '';
    const nextVideoNotes = session.videoBroadcast?.notes || '';
    const nextTheme: PlayerThemeMode =
      session.defaultTheme === 'dark' ? 'dark' : 'light';

    setEditingSlug(session.slug);
    setStep(1);
    setMaxUnlockedStep(9);
    setWizardError(null);
    setLocalSaveNotice(null);
    setConfirmModalOpen(false);
    setAudioUrl(nextAudio);
    setDurationSec(nextDur);
    setSplitPointsSec(existingSplits);
    setTracks(mappedTracks);
    setBadgeLabel(nextBadge);
    setRecordedIsoDate(nextIso);
    setCustomRecordedDate(nextDateText);
    setRhythmStart(rhythm.start);
    setRhythmEnd(rhythm.end);
    setTitleText(nextTitle);
    setTitleTouched(true);
    setMinistryName(nextMinName);
    setMinistryRole(nextMinRole);
    setMinistryImageUrl(nextMinImg);
    setMinistryBio(nextMinBio);
    setCoverCrops(nextCrops);
    setStyleName(nextStyleName);
    setStyleSubtitle(nextStyleSub);
    setStyleSubtitleTouched(true);
    setStyleImageUrl(nextStyleImg);
    setStyleImageTouched(Boolean(session.styleCategory?.imageUrl));
    setStyleDescription(nextStyleDesc);
    setVideoEnabled(nextVideoEnabled);
    setVideoUrl(nextVideoUrl);
    setVideoTimestampLabel(nextVideoTs);
    setVideoTitle(nextVideoTitle);
    setVideoSubtitle(nextVideoSub);
    setVideoThumbUrl(nextVideoThumb);
    setVideoNotes(nextVideoNotes);
    setParsedYtSeconds(
      nextVideoUrl ? parseYoutubeTimestampSeconds(nextVideoUrl) : null
    );
    setPreviewTheme(nextTheme);

    setSavedDraftSignature(
      buildDraftSignature({
        audioUrl: nextAudio,
        durationSec: nextDur,
        splitPointsSec: existingSplits,
        tracks: mappedTracks,
        badgeLabel: nextBadge,
        recordedIsoDate: nextIso,
        customRecordedDate: nextDateText,
        rhythmStart: rhythm.start,
        rhythmEnd: rhythm.end,
        titleText: nextTitle,
        ministryName: nextMinName,
        ministryRole: nextMinRole,
        ministryImageUrl: nextMinImg,
        ministryBio: nextMinBio,
        coverCrops: nextCrops,
        styleName: nextStyleName,
        styleSubtitle: nextStyleSub,
        styleImageUrl: nextStyleImg,
        styleDescription: nextStyleDesc,
        videoEnabled: nextVideoEnabled,
        videoUrl: nextVideoUrl,
        videoTimestampLabel: nextVideoTs,
        videoTitle: nextVideoTitle,
        videoSubtitle: nextVideoSub,
        videoThumbUrl: nextVideoThumb,
        videoNotes: nextVideoNotes,
        previewTheme: nextTheme,
      })
    );

    setViewMode('wizard');
  };

  // Navigate to step with helpful auto-fills
  const goToStep = useCallback(
    (targetStep: WizardStep) => {
      setWizardError(null);
      if (targetStep === 5 && !titleTouched) {
        const joined = tracks
          .map((t) => t.title.trim().toUpperCase())
          .filter(Boolean)
          .join(' + ');
        if (joined) setTitleText(joined);
      }
      if (targetStep === 7) {
        if (!styleSubtitleTouched && !styleSubtitle.trim()) {
          const firstAuthor = tracks[0]?.artist?.trim();
          if (firstAuthor) setStyleSubtitle(firstAuthor);
        }
        if (!styleImageTouched) {
          const songKey = tracks[0]?.title?.trim().toLowerCase();
          const authorKey = (tracks[0]?.artist || styleSubtitle).trim().toLowerCase();
          const matchedAlbum =
            (songKey ? catalogInsights.composerAlbumMap.get(`song:${songKey}`) : undefined) ||
            (authorKey ? catalogInsights.composerAlbumMap.get(`artist:${authorKey}`) : undefined);
          if (matchedAlbum?.imageUrl) {
            setStyleImageUrl(matchedAlbum.imageUrl);
          }
        }
      }
      if (
        targetStep === 8 &&
        !videoThumbUrl.trim() &&
        matchedSameDaySession?.videoBroadcast?.thumbnailUrl
      ) {
        setVideoThumbUrl(matchedSameDaySession.videoBroadcast.thumbnailUrl);
      }
      setStep(targetStep);
      setMaxUnlockedStep((prev) => (targetStep > prev ? targetStep : prev));
    },
    [
      catalogInsights.composerAlbumMap,
      matchedSameDaySession,
      styleImageTouched,
      styleSubtitle,
      styleSubtitleTouched,
      titleTouched,
      tracks,
      videoThumbUrl,
    ]
  );

  // Step 2 completion handler (from WaveformSplitEditor)
  const handleWaveformDone = useCallback(
    (result: {
      durationSec: number;
      boundaries: SplitTrackBoundary[];
      splitPointsSec: number[];
    }) => {
      setDurationSec(result.durationSec);
      setSplitPointsSec(result.splitPointsSec);
      setTracks((prev) =>
        result.boundaries.map((b, idx) => {
          const existing = prev[idx];
          return {
            id: existing?.id || `nw-tr-${Date.now()}-${idx + 1}`,
            title: existing?.title || '',
            artist: existing?.artist || '',
            startSec: b.startSec,
            endSec: b.endSec,
            lyricsText: existing?.lyricsText || '',
          };
        })
      );
      goToStep(3);
    },
    [goToStep]
  );

  const handleTrackTitleChange = (idx: number, nextTitle: string) => {
    setTracks((prev) =>
      prev.map((tr, i) => {
        if (i !== idx) return tr;
        const match = catalogInsights.songAuthorMap.get(
          nextTitle.trim().toLowerCase()
        ) as { title: string; artist: string; lyrics?: string } | undefined;
        const shouldFillAuthor = Boolean(match?.artist && !tr.artist.trim());
        const shouldFillLyrics = Boolean(
          match?.lyrics?.trim() && !tr.lyricsText.trim()
        );
        return {
          ...tr,
          title: nextTitle,
          artist: shouldFillAuthor && match ? match.artist : tr.artist,
          lyricsText:
            shouldFillLyrics && match?.lyrics ? match.lyrics : tr.lyricsText,
        };
      })
    );
  };

  const handleYoutubeUrlChange = (val: string) => {
    setVideoUrl(val);
    const secs = parseYoutubeTimestampSeconds(val);
    setParsedYtSeconds(secs);
    if (secs !== null) {
      setVideoTimestampLabel(`Início em ${formatLongTimestamp(secs)}`);
    }
  };

  // Build live WorshipSession object for Desktop + Mobile preview and saving
  const previewSession: WorshipSession = useMemo(() => {
    const cleanParts = titleText
      .split('+')
      .map((s) => s.trim())
      .filter(Boolean);

    const normalizedTracks: MedleyTrack[] = tracks.map((tr, idx) => ({
      id: tr.id,
      number: String(idx + 1).padStart(2, '0'),
      title: tr.title.trim() || `Música ${idx + 1}`,
      artist: tr.artist.trim() || ministryName.trim() || 'Ministração',
      startSec: tr.startSec,
      endSec: Math.max(tr.startSec, tr.endSec),
      timeRangeLabel: `${formatTime(tr.startSec)} - ${formatTime(
        Math.max(tr.startSec, tr.endSec)
      )}`,
      lyrics: tr.lyricsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    }));

    const resolvedParts =
      cleanParts.length > 0
        ? cleanParts
        : normalizedTracks.map((t) => t.title.toUpperCase()).filter(Boolean);

    const safeParts = resolvedParts.length > 0 ? resolvedParts : ['NOVO LOUVOR'];
    const baseSlug =
      editingSlug || slugify(safeParts.join('-')) || 'novo-louvor';
    const maxTrackEnd = normalizedTracks.reduce(
      (acc, tr) => Math.max(acc, tr.endSec),
      0
    );

    const iso = recordedIsoDate || toIsoDateString(new Date());
    const formattedDate =
      customRecordedDate.trim() || formatPortugueseLongDate(iso) || 'Hoje';

    return {
      id: `session-${baseSlug}`,
      slug: baseSlug,
      href: `/p/${baseSlug}`,
      isExample: false,
      defaultTheme: previewTheme,
      headerKicker: 'GRAVAÇÃO AO VIVO',
      headerBrand: formatBrandName('REC Music'),
      badgeLabel: badgeLabel.trim() || 'Culto de Avivamento',
      titleParts: safeParts,
      recordedDate: formattedDate,
      recordedIsoDate: iso,
      recordedRelative:
        (browserTodayMidnightTs !== null
          ? computeRelativeDateLabel(iso, baseSlug, browserTodayMidnightTs)
          : null) || 'Gravado hoje',
      audioSrc: isSafeMediaUrl(audioUrl) ? audioUrl.trim() : '',
      defaultDurationSec: durationSec > 0 ? durationSec : maxTrackEnd || 180,
      tracks: normalizedTracks,
      ministry: {
        kicker: 'MINISTRAÇÃO',
        name: ministryName.trim() || 'Equipe de Louvor',
        role: ministryRole.trim() || 'Voz & Ministração',
        imageUrl: isSafeMediaUrl(ministryImageUrl)
          ? ministryImageUrl.trim() || WORSHIP_SESSION.ministry.imageUrl
          : WORSHIP_SESSION.ministry.imageUrl,
        bio: ministryBio.trim(),
      },
      coverCrops,
      styleCategory: {
        kicker: 'ESTILO & RAIZ',
        name: styleName.trim() || 'Contemporâneo',
        subtitle:
          styleSubtitle.trim() ||
          normalizedTracks[0]?.artist ||
          'Adoração Congregacional',
        imageUrl: isSafeMediaUrl(styleImageUrl)
          ? styleImageUrl.trim() || WORSHIP_SESSION.styleCategory.imageUrl
          : WORSHIP_SESSION.styleCategory.imageUrl,
        description: styleDescription.trim(),
      },
      rhythm: {
        start: rhythmStart,
        end: rhythmEnd,
      },
      videoBroadcast: {
        enabled: videoEnabled,
        title: videoTitle.trim() || 'Culto em Vídeo',
        subtitle: videoSubtitle.trim() || 'Canal Oficial',
        badge: 'TRANSMISSÃO AO VIVO',
        ctaText: 'Ir direto para o momento do louvor',
        timestampLabel: videoTimestampLabel.trim() || 'Início em 00:00',
        thumbnailUrl: isSafeMediaUrl(videoThumbUrl)
          ? videoThumbUrl.trim() || WORSHIP_SESSION.videoBroadcast.thumbnailUrl
          : WORSHIP_SESSION.videoBroadcast.thumbnailUrl,
        videoUrl:
          videoUrl.trim() && isSafeMediaUrl(videoUrl) ? videoUrl.trim() : undefined,
        notes: videoNotes.trim(),
      },
    };
  }, [
    audioUrl,
    badgeLabel,
    browserTodayMidnightTs,
    coverCrops,
    customRecordedDate,
    durationSec,
    editingSlug,
    ministryBio,
    ministryImageUrl,
    ministryName,
    ministryRole,
    previewTheme,
    recordedIsoDate,
    rhythmEnd,
    rhythmStart,
    styleDescription,
    styleImageUrl,
    styleName,
    styleSubtitle,
    titleText,
    tracks,
    videoEnabled,
    videoNotes,
    videoSubtitle,
    videoThumbUrl,
    videoTimestampLabel,
    videoTitle,
    videoUrl,
  ]);

  const handleSaveEditLocally = async (returnToCatalog = false) => {
    if (!audioUrl.trim() || !isSafeMediaUrl(audioUrl)) {
      setWizardError('Informe um link direto válido para o áudio MP3 na Etapa 1.');
      setConfirmModalOpen(false);
      setStep(1);
      return;
    }

    setIsSaving(true);
    setWizardError(null);
    try {
      const existing = editingSlug
        ? catalogSessions.find((s) => s.slug === editingSlug)
        : null;

      let finalSlug = editingSlug || previewSession.slug;
      if (!editingSlug) {
        const used = new Set(catalogSessions.map((s) => s.slug));
        const base = finalSlug;
        let idx = 2;
        while (used.has(finalSlug)) {
          finalSlug = `${base}-${idx}`;
          idx += 1;
        }
      }

      const finalSession: WorshipSession = {
        ...previewSession,
        id: existing?.id || `session-${finalSlug}`,
        slug: finalSlug,
        href: `/p/${finalSlug}`,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      delete finalSession.waveformPeaks;

      const nextList = editingSlug
        ? catalogSessions.map((s) => (s.slug === editingSlug ? finalSession : s))
        : [finalSession, ...catalogSessions];

      await onSaveCatalogList(nextList, { countAsEdit: true });
      setEditingSlug(finalSlug);
      setSavedDraftSignature(currentDraftSignature);
      setConfirmModalOpen(false);
      setLocalSaveNotice('Alteração salva! Continue editando ou clique em Registrar para publicar.');
      setTimeout(() => setLocalSaveNotice(null), 4000);

      if (returnToCatalog) {
        setViewMode('catalog');
      }
    } catch {
      setWizardError('Não foi possível salvar a alteração localmente.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (slug: string) => {
    const nextList = catalogSessions.filter((s) => s.slug !== slug);
    setConfirmDeleteSlug(null);
    await onSaveCatalogList(nextList, { countAsEdit: true });
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return catalogSessions;
    return catalogSessions.filter((s) =>
      [
        s.titleParts.join(' '),
        s.ministry?.name || '',
        s.badgeLabel || '',
        s.styleCategory?.name || '',
        s.recordedDate || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [catalogSearch, catalogSessions]);

  const renderOrangePlusTitle = (parts: string[]) => (
    <>
      {parts.map((part, idx) => (
        <span key={`${part}-${idx}`}>
          {idx > 0 && <span className="text-[#E85D24] mx-1">+</span>}
          <span>{part}</span>
        </span>
      ))}
    </>
  );

  // ONLY show fixed floating bottom Save / Register bar inside Gerenciador Novo when changed or pending
  const showFloatingBar =
    (viewMode === 'wizard' && isDirty) ||
    hasPendingGithubSync ||
    githubSyncNotice !== null;

  return (
    <div className="flex flex-col gap-6">
      {/* ==================== VIEW 1: CREATIVE VISUAL CATALOG ==================== */}
      {viewMode === 'catalog' && (
        <>
          <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="font-condensed text-[11px] uppercase tracking-[0.18em] text-[#FF8A5B] font-bold">
                Gerenciador Novo • Fluxo Criativo em Etapas
              </span>
              <h2 className="font-sans text-[20px] font-extrabold text-white mt-0.5">
                Catálogo Visual de Louvores ({catalogSessions.length})
              </h2>
              <p className="text-[12.5px] text-white/55 mt-0.5">
                Clique em qualquer louvor para editar por etapas com preview ao vivo, salve quantas alterações quiser e registre tudo ao final.
              </p>
            </div>

            <button
              type="button"
              onClick={startNewWorship}
              className="h-11 px-5 rounded-full bg-[#E85D24] hover:bg-[#D94E18] text-white font-sans text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#E85D24]/25 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={2.6} />
              <span>Novo Louvor</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Buscar louvor por título, cantor, culto ou estilo..."
              className="w-full h-11 pl-11 pr-4 rounded-2xl bg-[#16161B] border border-white/10 text-[13.5px] text-white placeholder:text-white/35 focus:outline-none focus:border-[#E85D24]"
            />
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/15 bg-[#16161B]/60 p-10 text-center flex flex-col items-center gap-3">
              <Music className="w-8 h-8 text-[#FF8A5B]" />
              <p className="text-[14px] font-semibold text-white">
                Nenhum louvor encontrado.
              </p>
              <button
                type="button"
                onClick={startNewWorship}
                className="h-10 px-5 rounded-full bg-white text-[#111115] text-[13px] font-bold cursor-pointer"
              >
                Criar Primeiro Louvor
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredCatalog.map((session) => {
                const privateViews =
                  crmData?.viewsBySlug?.[session.slug]?.viewCount || 0;
                const isConfirming = confirmDeleteSlug === session.slug;

                return (
                  <article
                    key={session.slug}
                    className="group rounded-3xl bg-[#16161B] border border-white/[0.08] hover:border-[#E85D24]/50 overflow-hidden flex flex-col transition-all shadow-lg"
                  >
                    <div
                      onClick={() => startEditingWorship(session)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          startEditingWorship(session);
                        }
                      }}
                      className="relative h-44 bg-[#0E0E12] overflow-hidden cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={session.ministry?.imageUrl || WORSHIP_SESSION.ministry.imageUrl}
                        alt={session.ministry?.name || 'Louvor'}
                        referrerPolicy="no-referrer"
                        style={getCoverCropStyle(session.coverCrops?.card)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#16161B] via-[#16161B]/35 to-black/30" />

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[10.5px] font-bold uppercase tracking-wider text-white border border-white/10 truncate max-w-[170px]">
                          {session.badgeLabel}
                        </span>
                        <span className="px-2 py-1 rounded-full bg-black/65 backdrop-blur-md text-[10.5px] font-semibold text-[#8CA6FF] inline-flex items-center gap-1 tabular-nums">
                          <Eye className="w-3 h-3" />
                          {privateViews}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3.5 right-3.5">
                        <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-[#FF8A5B] block truncate">
                          {session.ministry?.name || 'Ministração'}
                        </span>
                        <h3 className="font-sans text-[15px] font-extrabold text-white leading-snug line-clamp-2 mt-0.5">
                          {renderOrangePlusTitle(session.titleParts)}
                        </h3>
                      </div>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-2 border-t border-white/[0.06] bg-[#141419]">
                      <div className="flex items-center gap-2 text-[11.5px] text-white/55 truncate">
                        <span>{session.tracks.length} faixas</span>
                        <span>•</span>
                        <span className="tabular-nums">
                          {formatTime(session.defaultDurationSec)}
                        </span>
                        <span>•</span>
                        <span className="truncate">{session.styleCategory?.name}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditingWorship(session)}
                          className="h-8 px-3 rounded-full bg-white text-[#111115] hover:bg-white/90 text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-[#E85D24]" />
                          <span>Editar</span>
                        </button>

                        <Link
                          href={session.href || `/p/${session.slug}`}
                          target="_blank"
                          aria-label="Abrir página pública"
                          className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white/75 flex items-center justify-center"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>

                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDelete(session.slug)}
                              className="h-8 px-2.5 rounded-full bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlug(null)}
                              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(session.slug)}
                            aria-label="Remover louvor"
                            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-red-500/20 text-white/60 hover:text-red-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ==================== VIEW 2: 9-STEP CREATIVE WIZARD ==================== */}
      {viewMode === 'wizard' && (
        <div className="flex flex-col gap-5">
          {/* Wizard Top Bar & Step Stepper */}
          <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-3.5 sm:p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setViewMode('catalog')}
                className="h-9 px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Catálogo</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="font-condensed text-[11.5px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                  {editingSlug ? `Editando: ${editingSlug}` : 'Novo Louvor · Passo a Passo'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-white font-mono text-[11px] font-bold">
                  {step}/9
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {WIZARD_STEPS.map((item) => {
                const isCurrent = step === item.step;
                const canClick =
                  editingSlug !== null || item.step <= maxUnlockedStep || item.step < step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    disabled={!canClick}
                    onClick={() => goToStep(item.step)}
                    className={`h-8 px-3 rounded-full text-[11.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-all shrink-0 ${
                      isCurrent
                        ? 'bg-[#E85D24] text-white shadow-md cursor-pointer'
                        : canClick
                          ? 'bg-[#0E0E12] text-white/80 hover:bg-white/10 cursor-pointer border border-white/10'
                          : 'bg-[#0E0E12]/60 text-white/30 border border-white/5 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-80">{item.step}.</span>
                    <span>{item.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {wizardError && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-3 text-[12.5px] text-red-200 font-medium">
              {wizardError}
            </div>
          )}

          {localSaveNotice && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-2.5 text-[12.5px] text-emerald-200 font-medium flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{localSaveNotice}</span>
            </div>
          )}

          {/* STEP 9: DUAL PREVIEW (DESKTOP + MOBILE) & FINAL SAVE */}
          {step === 9 ? (
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl bg-[#16161B] border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                    Etapa 9 • Conferência Final
                  </span>
                  <h2 className="font-sans text-[19px] font-extrabold text-white mt-0.5">
                    Preview ao Vivo no Desktop e no Celular
                  </h2>
                  <p className="text-[12.5px] text-white/55">
                    Revise o visual completo nos dois formatos antes de salvar para registro.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                    className="h-10 px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {previewTheme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-amber-300" />
                        <span>Tema Claro</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 text-[#8CA6FF]" />
                        <span>Tema Escuro</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmModalOpen(true)}
                    className="h-11 px-6 rounded-full bg-[#E85D24] hover:bg-[#D94E18] text-white text-[13.5px] font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Salvar louvor</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-8 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-white/70">
                    <Monitor className="w-4 h-4 text-[#8CA6FF]" />
                    <span>Preview Desktop</span>
                  </div>
                  <div
                    className={`w-full h-[640px] rounded-2xl border-2 border-white/15 overflow-y-auto overflow-x-hidden shadow-2xl ${
                      previewTheme === 'dark'
                        ? 'bg-[#0F0D0C] text-[#F5F1ED]'
                        : 'bg-[#F8F5F2] text-[#1A1817]'
                    }`}
                  >
                    <WorshipPlayerShell
                      session={previewSession}
                      previewMode
                      forcedTheme={previewTheme}
                      onPreviewThemeChange={setPreviewTheme}
                    />
                  </div>
                </div>

                <div className="xl:col-span-4 flex flex-col gap-2 items-center">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-white/70 w-full max-w-[380px]">
                    <Smartphone className="w-4 h-4 text-[#FF8A5B]" />
                    <span>Preview Mobile</span>
                  </div>
                  <div
                    className={`w-full max-w-[380px] h-[640px] rounded-[2.2rem] border-[6px] border-white/15 overflow-y-auto overflow-x-hidden shadow-2xl ${
                      previewTheme === 'dark'
                        ? 'bg-[#0F0D0C] text-[#F5F1ED]'
                        : 'bg-[#F8F5F2] text-[#1A1817]'
                    }`}
                  >
                    <WorshipPlayerShell
                      session={previewSession}
                      previewMode
                      forcedTheme={previewTheme}
                      onPreviewThemeChange={setPreviewTheme}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => goToStep(8)}
                  className="h-11 px-5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmModalOpen(true)}
                  className="h-11 px-6 rounded-full bg-white text-[#111115] text-[13.5px] font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#E85D24]" strokeWidth={2.6} />
                  <span>Salvar louvor</span>
                </button>
              </div>
            </div>
          ) : (
            /* ==================== STEPS 1 TO 8: FORM LEFT + LIVE MOBILE PREVIEW RIGHT ==================== */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-3xl bg-[#16161B] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-5">
                {/* STEP 1: AUDIO LINK STRICTLY */}
                {step === 1 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#E85D24]/15 text-[#FF8A5B] flex items-center justify-center">
                        <Music className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                          Etapa 1 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Link do Áudio do Louvor
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[12.5px] font-semibold text-white/80">
                        Link direto do arquivo MP3 / M4A
                      </label>
                      <input
                        type="url"
                        value={audioUrl}
                        onChange={(e) => setAudioUrl(e.target.value)}
                        placeholder="https://.../louvor.mp3"
                        className="w-full h-12 px-4 rounded-2xl bg-[#0E0E12] border border-white/12 text-[14px] text-white placeholder:text-white/30 focus:outline-none focus:border-[#E85D24]"
                      />
                      {audioUrl.trim() && !isSafeMediaUrl(audioUrl) && (
                        <p className="text-[11.5px] text-red-400">
                          Use uma URL válida iniciada por https://, http:// ou /.
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4 text-[12px] text-white/60 leading-relaxed">
                      Na próxima etapa o sistema lê automaticamente o áudio deste link em memória apenas para gerar o gráfico das ondas e ajudar a dividir os momentos, descartando tudo logo depois.
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!audioUrl.trim()) {
                            setWizardError(
                              'Cole o link do áudio para gerar as ondas na Etapa 2.'
                            );
                            return;
                          }
                          if (!isSafeMediaUrl(audioUrl)) {
                            setWizardError('URL de áudio inválida.');
                            return;
                          }
                          goToStep(2);
                        }}
                        className="h-11 px-6 rounded-full bg-[#E85D24] hover:bg-[#D94E18] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Gerar Ondas do Link</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 2: ADVANCED WAVEFORM SPLIT EDITOR (FROM LINK) */}
                {step === 2 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                        <Waves className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#8CA6FF] font-bold">
                          Etapa 2 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Dividir Músicas nas Ondas do Áudio
                        </h2>
                      </div>
                    </div>

                    <WaveformSplitEditor
                      audioUrl={audioUrl}
                      initialDurationSec={durationSec}
                      initialSplitPointsSec={splitPointsSec}
                      onDone={handleWaveformDone}
                    />
                  </>
                )}

                {/* STEP 3: SONGS */}
                {step === 3 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-2xl bg-[#E85D24]/15 text-[#FF8A5B] flex items-center justify-center">
                          <ListMusic className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                            Etapa 3 de 9
                          </span>
                          <h2 className="font-sans text-[18px] font-extrabold text-white">
                            Músicas do Louvor ({tracks.length})
                          </h2>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="h-9 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-[11.5px] font-semibold text-white cursor-pointer"
                      >
                        Reajustar ondas
                      </button>
                    </div>

                    <p className="text-[12px] text-white/55">
                      Preencha o nome, autor/compositor e letra de cada trecho marcado. Se a música já existir no catálogo, o autor será preenchido automaticamente.
                    </p>

                    <div className="flex flex-col gap-4">
                      {tracks.map((tr, idx) => (
                        <div
                          key={tr.id}
                          className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4 flex flex-col gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-condensed text-[12px] uppercase tracking-wider font-bold text-[#FF8A5B]">
                              Música {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] font-mono text-[11px] text-[#8CA6FF] flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTime(tr.startSec)} – {formatTime(tr.endSec)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-white/50 mb-1">
                                Nome da música
                              </label>
                              <input
                                type="text"
                                list="rec-existing-songs-list"
                                value={tr.title}
                                onChange={(e) => handleTrackTitleChange(idx, e.target.value)}
                                placeholder="Ex: Porque Ele Vive"
                                className="w-full h-10 px-3 rounded-xl bg-[#16161B] border border-white/10 text-[13px] font-semibold text-white focus:outline-none focus:border-[#E85D24]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-white/50 mb-1">
                                Autor / Compositor
                              </label>
                              <input
                                type="text"
                                value={tr.artist}
                                onChange={(e) =>
                                  setTracks((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, artist: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Ex: Harpa Cristã • William Gaither"
                                className="w-full h-10 px-3 rounded-xl bg-[#16161B] border border-white/10 text-[13px] text-white focus:outline-none focus:border-[#E85D24]"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <label className="block text-[11px] text-white/50">
                                Letra da música (uma linha por verso)
                              </label>
                              {(() => {
                                const match = catalogInsights.songAuthorMap.get(
                                  tr.title.trim().toLowerCase()
                                ) as
                                  | { title: string; artist: string; lyrics?: string }
                                  | undefined;
                                const savedLyrics = match?.lyrics?.trim() || '';
                                if (!savedLyrics) return null;
                                if (tr.lyricsText.trim() === savedLyrics) {
                                  return (
                                    <span className="text-[10.5px] font-medium text-emerald-400">
                                      Letra já puxada do catálogo
                                    </span>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTracks((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? { ...item, lyricsText: savedLyrics }
                                            : item
                                        )
                                      )
                                    }
                                    className="text-[10.5px] font-semibold text-[#FF8A5B] hover:underline cursor-pointer"
                                  >
                                    Usar letra salva
                                  </button>
                                );
                              })()}
                            </div>
                            <textarea
                              rows={4}
                              value={tr.lyricsText}
                              onChange={(e) =>
                                setTracks((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, lyricsText: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Cole aqui a letra deste momento..."
                              className="w-full p-3 rounded-xl bg-[#16161B] border border-white/10 text-[12.5px] text-white leading-relaxed focus:outline-none focus:border-[#E85D24]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <datalist id="rec-existing-songs-list">
                      {Array.from(catalogInsights.songAuthorMap.values()).map((entry) => (
                        <option key={entry.title} value={entry.title}>
                          {entry.artist}
                        </option>
                      ))}
                    </datalist>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(4)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Culto, Data &amp; Ritmo</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 4: CULTO TYPE (ALL CHIPS), DATE & RHYTHM */}
                {step === 4 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                        <Calendar className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#8CA6FF] font-bold">
                          Etapa 4 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Culto, Data &amp; Ritmo
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[12.5px] font-semibold text-white/80">
                        Tipo de Culto
                      </label>
                      <input
                        type="text"
                        value={badgeLabel}
                        onChange={(e) => setBadgeLabel(e.target.value)}
                        placeholder="Ex: Culto de Avivamento"
                        className="w-full h-11 px-4 rounded-xl bg-[#0E0E12] border border-white/12 text-[14px] text-white focus:outline-none focus:border-[#E85D24]"
                      />

                      {catalogInsights.allCults.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {catalogInsights.allCults.map((c) => {
                            const active =
                              badgeLabel.trim().toLowerCase() === c.name.toLowerCase();
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => setBadgeLabel(c.name)}
                                className={`h-8 px-3 rounded-full text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#E85D24] border-[#E85D24] text-white'
                                    : 'bg-[#0E0E12] border-white/10 text-white/75 hover:border-white/30'
                                }`}
                              >
                                {c.name} ({c.count})
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[12px] font-semibold text-white/75 mb-1">
                          Data exata do culto
                        </label>
                        <input
                          type="date"
                          value={recordedIsoDate}
                          onChange={(e) => {
                            const iso = e.target.value;
                            setRecordedIsoDate(iso);
                            setCustomRecordedDate(
                              iso ? formatPortugueseLongDate(iso) : ''
                            );
                          }}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13.5px] text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-semibold text-white/75 mb-1">
                          Texto da data exibida
                        </label>
                        <input
                          type="text"
                          value={customRecordedDate}
                          onChange={(e) => setCustomRecordedDate(e.target.value)}
                          placeholder="Ex: 14 de Junho"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13.5px] text-white"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4 flex flex-col gap-3">
                      <div>
                        <span className="text-[12.5px] font-semibold text-white block">
                          Perfil de Ritmo (uso interno / algoritmo aleatório)
                        </span>
                        <span className="text-[11px] text-white/45">
                          Oculto na tela pública para o ouvinte; usado apenas para transições musicais inteligentes.
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="block text-[11px] text-white/55 mb-1.5">
                            Como começa:
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {RHYTHM_LEVEL_OPTIONS.map((opt) => (
                              <button
                                key={`start-${opt.value}`}
                                type="button"
                                onClick={() => setRhythmStart(opt.value)}
                                className={`h-9 rounded-lg text-[12px] font-bold border cursor-pointer ${
                                  rhythmStart === opt.value
                                    ? 'bg-[#6487FF] border-[#6487FF] text-white'
                                    : 'bg-[#16161B] border-white/10 text-white/65'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] text-white/55 mb-1.5">
                            Como termina:
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {RHYTHM_LEVEL_OPTIONS.map((opt) => (
                              <button
                                key={`end-${opt.value}`}
                                type="button"
                                onClick={() => setRhythmEnd(opt.value)}
                                className={`h-9 rounded-lg text-[12px] font-bold border cursor-pointer ${
                                  rhythmEnd === opt.value
                                    ? 'bg-[#E85D24] border-[#E85D24] text-white'
                                    : 'bg-[#16161B] border-white/10 text-white/65'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(5)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Título Principal</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 5: MAIN TITLE */}
                {step === 5 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#E85D24]/15 text-[#FF8A5B] flex items-center justify-center">
                        <Type className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                          Etapa 5 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Título Principal do Louvor
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[12.5px] font-semibold text-white/80">
                          Separe as músicas com &quot; + &quot; (o sinal + fica laranja no app)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const joined = tracks
                              .map((t) => t.title.trim().toUpperCase())
                              .filter(Boolean)
                              .join(' + ');
                            if (joined) {
                              setTitleText(joined);
                              setTitleTouched(true);
                            }
                          }}
                          className="text-[11.5px] font-semibold text-[#8CA6FF] hover:underline cursor-pointer"
                        >
                          Puxar nomes da Etapa 3
                        </button>
                      </div>
                      <input
                        type="text"
                        value={titleText}
                        onChange={(e) => {
                          setTitleText(e.target.value);
                          setTitleTouched(true);
                        }}
                        placeholder="EX: TUDO É PERDA + É ELE + PORQUE ELE VIVE"
                        className="w-full h-12 px-4 rounded-xl bg-[#0E0E12] border border-white/12 text-[15px] font-bold text-white focus:outline-none focus:border-[#E85D24]"
                      />
                    </div>

                    <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4">
                      <span className="text-[11px] uppercase tracking-wider text-white/45 font-bold block mb-1.5">
                        Prévia Tipográfica
                      </span>
                      <div className="font-display text-[22px] sm:text-[26px] leading-tight text-white">
                        {renderOrangePlusTitle(previewSession.titleParts)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(4)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(6)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Cantor &amp; Corte da Capa</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 6: SINGER & COVER + CROP POPUP */}
                {step === 6 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                        <Mic2 className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#8CA6FF] font-bold">
                          Etapa 6 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Cantor, Foto de Capa &amp; Corte
                        </h2>
                      </div>
                    </div>

                    {catalogInsights.allSingers.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-[11.5px] font-semibold text-white/60">
                          Cantores já registrados (toque para preencher):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {catalogInsights.allSingers.map((singer) => {
                            const active =
                              ministryName.trim().toLowerCase() ===
                              singer.name.toLowerCase();
                            return (
                              <button
                                key={singer.name}
                                type="button"
                                onClick={() => {
                                  setMinistryName(singer.name);
                                  setMinistryRole(singer.role);
                                  if (singer.imageUrl) setMinistryImageUrl(singer.imageUrl);
                                  if (singer.bio) setMinistryBio(singer.bio);
                                }}
                                className={`h-9 pl-1.5 pr-3 rounded-full border inline-flex items-center gap-2 text-[12px] font-semibold transition-all cursor-pointer ${
                                  active
                                    ? 'bg-[#E85D24] border-[#E85D24] text-white'
                                    : 'bg-[#0E0E12] border-white/10 text-white/85 hover:border-white/30'
                                }`}
                              >
                                <div className="w-6 h-6 rounded-full overflow-hidden bg-black shrink-0">
                                  {singer.imageUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={singer.imageUrl}
                                      alt={singer.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                                <span>{singer.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11.5px] font-semibold text-white/75 mb-1">
                          Nome do Cantor / Ministração
                        </label>
                        <input
                          type="text"
                          value={ministryName}
                          onChange={(e) => setMinistryName(e.target.value)}
                          placeholder="Ex: Sarah Oliveira"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13.5px] text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-semibold text-white/75 mb-1">
                          Função
                        </label>
                        <input
                          type="text"
                          value={ministryRole}
                          onChange={(e) => setMinistryRole(e.target.value)}
                          placeholder="Ex: Voz & Teclado"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13.5px] text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[11.5px] font-semibold text-white/75">
                        Link da Foto Principal de Capa
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={ministryImageUrl}
                          onChange={(e) => setMinistryImageUrl(e.target.value)}
                          placeholder="https://..."
                          className="flex-1 h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                        />
                        <button
                          type="button"
                          disabled={!ministryImageUrl.trim() || !isSafeMediaUrl(ministryImageUrl)}
                          onClick={() => setCropModalOpen(true)}
                          className="h-11 px-4 rounded-xl bg-white text-[#111115] disabled:opacity-40 text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Crop className="w-4 h-4 text-[#E85D24]" />
                          <span>Ajustar Corte &amp; Zoom</span>
                        </button>
                      </div>
                    </div>

                    {ministryImageUrl.trim() && isSafeMediaUrl(ministryImageUrl) && (
                      <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-3.5 flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-15 rounded-lg overflow-hidden bg-black border border-white/15">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ministryImageUrl}
                              alt="Destaque"
                              referrerPolicy="no-referrer"
                              style={getCoverCropStyle(coverCrops?.hero)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="w-12 h-15 rounded-lg overflow-hidden bg-black border border-white/15">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ministryImageUrl}
                              alt="Card"
                              referrerPolicy="no-referrer"
                              style={getCoverCropStyle(coverCrops?.card)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-black border border-white/15">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ministryImageUrl}
                              alt="Player"
                              referrerPolicy="no-referrer"
                              style={getCoverCropStyle(coverCrops?.player)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="text-[11.5px] text-white/60">
                            <span className="font-semibold text-white block">
                              3 formatos sincronizados
                            </span>
                            <span>Destaque Home · Card Home · Player</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCropModalOpen(true)}
                          className="text-[12px] font-bold text-[#FF8A5B] hover:underline cursor-pointer"
                        >
                          Editar enquadramento
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(5)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(7)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Compositor &amp; Estilo</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 7: COMPOSER HIGHLIGHT & ALBUM COVER */}
                {step === 7 && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#E85D24]/15 text-[#FF8A5B] flex items-center justify-center">
                        <Disc3 className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                          Etapa 7 de 9
                        </span>
                        <h2 className="font-sans text-[18px] font-extrabold text-white">
                          Compositor, Estilo &amp; Capa do Álbum
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="text-[12px] font-semibold text-white/75">
                        Categoria / Estilo na Home
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {STYLE_PRESETS.map((preset) => {
                          const active =
                            styleName.trim().toLowerCase() ===
                            preset.value.toLowerCase();
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => setStyleName(preset.value)}
                              className={`h-9 px-4 rounded-full text-[12.5px] font-bold border transition-all cursor-pointer ${
                                active
                                  ? 'bg-white text-[#111115] border-white'
                                  : 'bg-[#0E0E12] text-white/75 border-white/10 hover:border-white/30'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11.5px] font-semibold text-white/75">
                            Compositor / Subtítulo em destaque
                          </label>
                          {tracks[0]?.artist && (
                            <button
                              type="button"
                              onClick={() => {
                                setStyleSubtitle(tracks[0].artist);
                                setStyleSubtitleTouched(true);
                              }}
                              className="text-[10.5px] text-[#8CA6FF] hover:underline cursor-pointer"
                            >
                              Puxar da 1ª música
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={styleSubtitle}
                          onChange={(e) => {
                            setStyleSubtitle(e.target.value);
                            setStyleSubtitleTouched(true);
                          }}
                          placeholder="Auto-preenchido com autor da 1ª música"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11.5px] font-semibold text-white/75 mb-1">
                          Nome do Estilo exibido
                        </label>
                        <input
                          type="text"
                          value={styleName}
                          onChange={(e) => setStyleName(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                        />
                      </div>
                    </div>

                    {/* Album / Composer Cover Input + Live Thumbnail Preview */}
                    <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-3.5 flex items-center gap-3.5">
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-black border border-white/15 shrink-0">
                        {styleImageUrl.trim() && isSafeMediaUrl(styleImageUrl) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={styleImageUrl}
                            alt="Capa do álbum"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30">
                            <Disc3 className="w-6 h-6" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <label className="block text-[11.5px] font-semibold text-white/75 mb-1">
                          Capa do Álbum do Compositor (URL ou imagem salva)
                        </label>
                        <input
                          type="text"
                          value={styleImageUrl}
                          onChange={(e) => {
                            setStyleImageUrl(e.target.value);
                            setStyleImageTouched(true);
                          }}
                          placeholder="https://..."
                          className="w-full h-10 px-3 rounded-xl bg-[#16161B] border border-white/12 text-[12.5px] text-white"
                        />
                      </div>
                    </div>

                    {catalogInsights.distinctAlbumCovers.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-[11.5px] font-semibold text-white/60">
                          Capas de álbuns já definidas no catálogo (toque para usar):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {catalogInsights.distinctAlbumCovers.map((alb, idx) => {
                            const active = styleImageUrl.trim() === alb.imageUrl;
                            return (
                              <button
                                key={`alb-pick-${idx}`}
                                type="button"
                                title={alb.label}
                                onClick={() => {
                                  setStyleImageUrl(alb.imageUrl);
                                  setStyleImageTouched(true);
                                }}
                                className={`h-10 pl-1.5 pr-3 rounded-full border inline-flex items-center gap-2 text-[11.5px] font-semibold cursor-pointer transition-all ${
                                  active
                                    ? 'bg-[#E85D24] border-[#E85D24] text-white'
                                    : 'bg-[#0E0E12] border-white/10 text-white/75 hover:border-white/30'
                                }`}
                              >
                                <div className="w-7 h-7 rounded-full overflow-hidden bg-black shrink-0">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={alb.imageUrl}
                                    alt={alb.label}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <span className="max-w-[115px] truncate">{alb.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11.5px] font-semibold text-white/75 mb-1">
                        Descrição breve (opcional)
                      </label>
                      <input
                        type="text"
                        value={styleDescription}
                        onChange={(e) => setStyleDescription(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(6)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(8)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Transmissão YouTube</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                {/* STEP 8: YOUTUBE LIVE BROADCAST */}
                {step === 8 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-2xl bg-[#6487FF]/15 text-[#8CA6FF] flex items-center justify-center">
                          <Video className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="font-condensed text-[11px] uppercase tracking-widest text-[#8CA6FF] font-bold">
                            Etapa 8 de 9
                          </span>
                          <h2 className="font-sans text-[18px] font-extrabold text-white">
                            Transmissão ao Vivo (YouTube)
                          </h2>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={videoEnabled}
                          onChange={(e) => setVideoEnabled(e.target.checked)}
                          className="w-4 h-4 accent-[#E85D24]"
                        />
                        <span>Exibir bloco</span>
                      </label>
                    </div>

                    {videoEnabled && (
                      <div className="flex flex-col gap-3.5">
                        <div>
                          <label className="block text-[12px] font-semibold text-white/80 mb-1">
                            Link do YouTube (com tempo ex: ?t=8619)
                          </label>
                          <input
                            type="url"
                            value={videoUrl}
                            onChange={(e) => handleYoutubeUrlChange(e.target.value)}
                            placeholder="https://www.youtube.com/watch?v=...&t=8619"
                            className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                          />
                          {parsedYtSeconds !== null && (
                            <p className="text-[11.5px] text-emerald-300 mt-1 flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                Minutagem detectada automaticamente: {formatLongTimestamp(parsedYtSeconds)}
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-white/55 mb-1">
                              Título do card
                            </label>
                            <input
                              type="text"
                              value={videoTitle}
                              onChange={(e) => setVideoTitle(e.target.value)}
                              className="w-full h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[12.5px] text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-white/55 mb-1">
                              Subtítulo / Canal
                            </label>
                            <input
                              type="text"
                              value={videoSubtitle}
                              onChange={(e) => setVideoSubtitle(e.target.value)}
                              className="w-full h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[12.5px] text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-white/55 mb-1">
                              Tempo inicial
                            </label>
                            <input
                              type="text"
                              value={videoTimestampLabel}
                              onChange={(e) => setVideoTimestampLabel(e.target.value)}
                              className="w-full h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-[12.5px] font-mono text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[12px] font-semibold text-white/80 mb-1">
                            Link da Thumbnail (16:9)
                          </label>
                          <input
                            type="url"
                            value={videoThumbUrl}
                            onChange={(e) => setVideoThumbUrl(e.target.value)}
                            placeholder="https://i.ytimg.com/vi/.../maxresdefault.jpg"
                            className="w-full h-11 px-3.5 rounded-xl bg-[#0E0E12] border border-white/12 text-[13px] text-white"
                          />
                          {autoThumbMatchNotice && (
                            <p className="text-[11px] text-[#8CA6FF] mt-1">
                              {autoThumbMatchNotice}
                            </p>
                          )}
                        </div>

                        {catalogInsights.last10Thumbnails.length > 0 && (
                          <div className="flex flex-col gap-2">
                            <span className="text-[11.5px] font-semibold text-white/60">
                              Últimas 10 capas de transmissão usadas (clique para reutilizar):
                            </span>
                            <div className="grid grid-cols-5 gap-2">
                              {catalogInsights.last10Thumbnails.map((thumb, idx) => {
                                const active = videoThumbUrl.trim() === thumb.url;
                                return (
                                  <button
                                    key={`thumb-hist-${idx}`}
                                    type="button"
                                    onClick={() => setVideoThumbUrl(thumb.url)}
                                    title={`${thumb.label} (${thumb.date})`}
                                    className={`relative aspect-video rounded-lg overflow-hidden border transition-all cursor-pointer ${
                                      active
                                        ? 'border-[#E85D24] ring-2 ring-[#E85D24]'
                                        : 'border-white/15 opacity-75 hover:opacity-100'
                                    }`}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={thumb.url}
                                      alt={thumb.label}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(7)}
                        className="h-11 px-5 rounded-full bg-white/[0.08] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(9)}
                        className="h-11 px-6 rounded-full bg-[#E85D24] text-white text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Preview Duplo &amp; Salvar</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* RIGHT COLUMN: LIVE MOBILE PREVIEW DOCKED ACROSS STEPS 1..8 */}
              <div className="lg:col-span-5 lg:sticky lg:top-6 flex flex-col gap-2.5 items-center">
                <div className="w-full max-w-[390px] flex items-center justify-between px-1">
                  <span className="font-condensed text-[11.5px] uppercase tracking-widest text-[#8CA6FF] font-bold inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Preview Celular ao Vivo
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
                    }
                    className="h-7 px-2.5 rounded-full bg-white/[0.08] text-white/80 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {previewTheme === 'dark' ? (
                      <>
                        <Sun className="w-3 h-3 text-amber-300" />
                        <span>Claro</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3 h-3 text-[#8CA6FF]" />
                        <span>Escuro</span>
                      </>
                    )}
                  </button>
                </div>

                <div
                  className={`w-full max-w-[390px] h-[640px] rounded-[2.2rem] border-[6px] border-white/15 overflow-y-auto overflow-x-hidden shadow-2xl ${
                    previewTheme === 'dark'
                      ? 'bg-[#0F0D0C] text-[#F5F1ED]'
                      : 'bg-[#F8F5F2] text-[#1A1817]'
                  }`}
                >
                  <WorshipPlayerShell
                    session={previewSession}
                    previewMode
                    forcedTheme={previewTheme}
                    onPreviewThemeChange={setPreviewTheme}
                  />
                </div>
              </div>
            </div>
          )}

          {/* MODAL DE CORTE E ENQUADRAMENTO DA CAPA (ETAPA 6) */}
          <CoverCropEditorModal
            open={cropModalOpen}
            imageUrl={ministryImageUrl}
            singerName={ministryName}
            titlePreview={previewSession.titleParts.join(' + ')}
            initialCrops={coverCrops}
            onSave={(nextCrops) => setCoverCrops(nextCrops)}
            onClose={() => setCropModalOpen(false)}
          />

          {/* POPUP DE CONFIRMAÇÃO AO CONCLUIR A ETAPA 9 */}
          {confirmModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Confirmar salvamento do louvor"
              onClick={() => !isSaving && setConfirmModalOpen(false)}
              className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl bg-[#16161B] border border-white/15 p-6 text-white shadow-2xl flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                      Salvar para Registro
                    </span>
                    <h3 className="font-sans text-[19px] font-extrabold text-white mt-0.5">
                      Salvar este louvor na lista?
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setConfirmModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-2xl bg-[#0E0E12] border border-white/10 p-4 flex flex-col gap-2 text-[13px]">
                  <div className="font-bold text-white">
                    {renderOrangePlusTitle(previewSession.titleParts)}
                  </div>
                  <div className="text-white/65">
                    {previewSession.ministry.name} • {previewSession.badgeLabel} •{' '}
                    {previewSession.recordedDate}
                  </div>
                  <div className="text-white/50 text-[12px]">
                    {previewSession.tracks.length} músicas • Duração{' '}
                    {formatTime(previewSession.defaultDurationSec)} • Estilo{' '}
                    {previewSession.styleCategory.name}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setConfirmModalOpen(false)}
                    className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/15 text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Revisar
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveEditLocally(true)}
                    className="h-11 px-6 rounded-full bg-[#E85D24] hover:bg-[#D94E18] text-white text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.5} />
                    <span>{isSaving ? 'Salvando...' : 'Salvar e voltar'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* BARRA FLUTUANTE FIXA EXCLUSIVA DO GERENCIADOR NOVO: APARECE SÓ QUANDO HÁ ALTERAÇÃO OU REGISTRO PENDENTE */}
      {showFloatingBar && (
        <div className="fixed bottom-4 left-4 right-4 lg:left-24 xl:left-64 z-50 flex justify-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-3xl rounded-2xl bg-[#16161B]/95 backdrop-blur-xl border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.68)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  githubSyncNotice?.kind === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : githubSyncNotice?.kind === 'error' ||
                      githubSyncNotice?.kind === 'needs-token'
                    ? 'bg-amber-500/20 text-amber-300'
                    : isDirty
                    ? 'bg-[#6487FF]/20 text-[#8CA6FF]'
                    : 'bg-[#E85D24]/20 text-[#FF8A5B]'
                }`}
              >
                {isDirty ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <CloudUpload className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0">
                <p className="font-sans text-[13px] font-bold text-white leading-tight">
                  {githubSyncNotice
                    ? githubSyncNotice.kind === 'success'
                      ? 'Alterações registradas no sistema!'
                      : 'Aviso no registro'
                    : isDirty
                    ? 'Alteração detectada neste louvor'
                    : `${pendingChangesCount || 1} ${
                        (pendingChangesCount || 1) === 1
                          ? 'alteração salva pronta'
                          : 'alterações salvas prontas'
                      } para registrar`}
                </p>
                <p className="font-sans text-[11.5px] text-white/60 truncate mt-0.5">
                  {githubSyncNotice
                    ? githubSyncNotice.text
                    : isDirty
                    ? 'Salve esta mudança antes de continuar ou registrar tudo no sistema.'
                    : 'Continue editando/criando outros louvores ou registre tudo agora.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 justify-end flex-wrap">
              {viewMode === 'wizard' && isDirty && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveEditLocally(false)}
                  className="h-9 px-4 rounded-full bg-white text-[#111115] hover:bg-white/90 disabled:opacity-60 text-[12px] font-bold inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#3164F4]" />
                  <span>{isSaving ? 'Salvando...' : 'Salvar alteração'}</span>
                </button>
              )}

              {(hasPendingGithubSync || isDirty) && (
                <button
                  type="button"
                  disabled={!hasPendingGithubSync || isSyncingGithub}
                  onClick={() => void onRegisterToGithub()}
                  title={
                    !hasPendingGithubSync
                      ? 'Salve uma alteração primeiro para habilitar o registro'
                      : 'Enviar todas as alterações salvas para o GitHub'
                  }
                  className="h-9 px-4 rounded-full bg-[#E85D24] hover:bg-[#D94E18] disabled:opacity-40 text-white text-[12px] font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:cursor-not-allowed"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>
                    {isSyncingGithub
                      ? 'Registrando...'
                      : pendingChangesCount > 0
                      ? `Registrar (${pendingChangesCount})`
                      : 'Registrar'}
                  </span>
                </button>
              )}

              {hasPendingGithubSync && (
                <button
                  type="button"
                  onClick={onExportJson}
                  title="Baixar cópia louvores.json"
                  className="h-9 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/70 hover:text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#8CA6FF]" />
                  <span className="hidden sm:inline">.json</span>
                </button>
              )}

              {githubSyncNotice && !isDirty && !hasPendingGithubSync && (
                <button
                  type="button"
                  onClick={onDismissGithubNotice}
                  aria-label="Fechar aviso"
                  className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/75 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
