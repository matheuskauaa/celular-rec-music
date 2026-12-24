export type RecadoTitleTracking = 'tight' | 'normal' | 'wide' | 'wider';

export type RecadoPlaylistKind = 'culto' | 'style' | 'recent' | 'all';

export interface RecadoPlaylistTarget {
  kind: RecadoPlaylistKind;
  value: string;
}

export interface RecadoPalettePreset {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  cssGradient: string;
}

export const RECADO_PALETTE_PRESETS: RecadoPalettePreset[] = [
  {
    id: 'avivamento',
    label: 'Fogo Avivamento',
    primary: '#D94E18',
    secondary: '#7C2D12',
    accent: '#FF9E6B',
    glow: 'rgba(217, 78, 24, 0.55)',
    cssGradient: 'linear-gradient(135deg, #431407, #9A3412, #D94E18, #7C2D12)',
  },
  {
    id: 'celebracao',
    label: 'Azul Celebração',
    primary: '#2563EB',
    secondary: '#1E3A8A',
    accent: '#93C5FD',
    glow: 'rgba(37, 99, 235, 0.5)',
    cssGradient: 'linear-gradient(135deg, #0F172A, #1E3A8A, #2563EB, #1D4ED8)',
  },
  {
    id: 'ceia',
    label: 'Vinho Santa Ceia',
    primary: '#9F1239',
    secondary: '#4C0519',
    accent: '#FDA4AF',
    glow: 'rgba(159, 18, 57, 0.55)',
    cssGradient: 'linear-gradient(135deg, #2A0610, #6B1128, #9F1239, #4C0519)',
  },
  {
    id: 'ensino',
    label: 'Esmeralda Ensino',
    primary: '#047857',
    secondary: '#064E3B',
    accent: '#6EE7B7',
    glow: 'rgba(4, 120, 87, 0.5)',
    cssGradient: 'linear-gradient(135deg, #042F2E, #065F46, #059669, #064E3B)',
  },
  {
    id: 'violeta',
    label: 'Violeta Noite',
    primary: '#6D28D9',
    secondary: '#2E1065',
    accent: '#C4B5FD',
    glow: 'rgba(109, 40, 217, 0.52)',
    cssGradient: 'linear-gradient(135deg, #1E1B4B, #4C1D95, #7C3AED, #2E1065)',
  },
  {
    id: 'ouro',
    label: 'Ouro Festa',
    primary: '#B45309',
    secondary: '#451A03',
    accent: '#FCD34D',
    glow: 'rgba(180, 83, 9, 0.5)',
    cssGradient: 'linear-gradient(135deg, #291503, #78350F, #D97706, #451A03)',
  },
];

export const RECADO_EVENT_PRESETS: {
  label: string;
  prefixLabel: string;
  title: string;
  serviceTypeMatch: string;
  palettePreset: string;
  defaultTime: string;
  playlistTarget: RecadoPlaylistTarget;
}[] = [
  {
    label: 'Culto de Avivamento',
    prefixLabel: 'Culto de',
    title: 'Avivamento',
    serviceTypeMatch: 'Culto de Avivamento',
    palettePreset: 'avivamento',
    defaultTime: '19:30',
    playlistTarget: { kind: 'culto', value: 'Culto de Avivamento' },
  },
  {
    label: 'Culto de Celebração',
    prefixLabel: 'Culto de',
    title: 'Celebração',
    serviceTypeMatch: 'Culto de Celebração',
    palettePreset: 'celebracao',
    defaultTime: '19:00',
    playlistTarget: { kind: 'culto', value: 'Culto de Celebração' },
  },
  {
    label: 'Culto de Ensino',
    prefixLabel: 'Culto de',
    title: 'Ensino',
    serviceTypeMatch: 'Culto de Ensino',
    palettePreset: 'ensino',
    defaultTime: '09:00',
    playlistTarget: { kind: 'culto', value: 'Culto de Ensino' },
  },
  {
    label: 'Culto da Santa Ceia',
    prefixLabel: 'Culto da',
    title: 'Santa Ceia',
    serviceTypeMatch: 'Santa Ceia',
    palettePreset: 'ceia',
    defaultTime: '19:00',
    playlistTarget: { kind: 'culto', value: 'Santa Ceia' },
  },
  {
    label: 'Círculo de Oração',
    prefixLabel: 'Noite de',
    title: 'Círculo de Oração',
    serviceTypeMatch: 'Círculo de Oração',
    palettePreset: 'violeta',
    defaultTime: '19:30',
    playlistTarget: { kind: 'style', value: 'classic' },
  },
  {
    label: 'Rec Conecta',
    prefixLabel: 'Encontro',
    title: 'Rec Conecta',
    serviceTypeMatch: 'Rec Conecta',
    palettePreset: 'ouro',
    defaultTime: '19:30',
    playlistTarget: { kind: 'style', value: 'animated' },
  },
];

export interface RecadoImageCrop {
  zoom: number; // 1.0 - 2.5
  posX: number; // 0 - 100 (%)
  posY: number; // 0 - 100 (%)
}

export const DEFAULT_RECADO_CROP: RecadoImageCrop = {
  zoom: 1,
  posX: 50,
  posY: 50,
};

export const DEFAULT_CALENDAR_WEEKDAY_SIZE = 100; // % scale (60 - 160)

export interface ChurchRecado {
  id: string;
  prefixLabel: string;
  title: string;
  serviceTypeMatch: string;
  preacher: string;
  dateIso: string; // YYYY-MM-DD
  timeStr: string; // HH:MM
  imageUrl: string;
  showBannerOnPlay: boolean;
  playlistTarget: RecadoPlaylistTarget;
  palettePreset: string;
  customBgColor?: string; // Optional hex #rrggbb for bottom banner background fade
  bannerCrop?: RecadoImageCrop;
  calendarCrop?: RecadoImageCrop;
  calendarWeekdaySize?: number; // % scale (60 - 160) for giant glass weekday text
  titleFontSizePx: number;
  subtitleSizePx: number;
  titleTracking: RecadoTitleTracking;
  notes?: string;
  updatedAt: string;
}

export interface ChurchRecadosFile {
  version: number;
  updatedAt: string;
  recados: ChurchRecado[];
}

export const DEFAULT_GITHUB_RECADOS_URL =
  'https://raw.githubusercontent.com/matheuskauaa/reporecmus/refs/heads/main/recados.json';

export function getRecadoPalette(presetId?: string): RecadoPalettePreset {
  return (
    RECADO_PALETTE_PRESETS.find((p) => p.id === presetId) ||
    RECADO_PALETTE_PRESETS[0]
  );
}

export function parseRecadoTimestamp(recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>): number {
  const mDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec((recado.dateIso || '').trim());
  if (!mDate) return NaN;
  const year = Number(mDate[1]);
  const month = Number(mDate[2]) - 1;
  const day = Number(mDate[3]);
  const mTime = /^(\d{1,2}):(\d{2})$/.exec((recado.timeStr || '19:00').trim());
  const hour = mTime ? Math.max(0, Math.min(23, Number(mTime[1]))) : 19;
  const minute = mTime ? Math.max(0, Math.min(59, Number(mTime[2]))) : 0;
  return new Date(year, month, day, hour, minute, 0, 0).getTime();
}

export function getUpcomingRecados(
  recados: ChurchRecado[],
  nowMs: number = Date.now(),
  gracePastMinutes = 120
): ChurchRecado[] {
  const minTs = nowMs - gracePastMinutes * 60 * 1000;
  return recados
    .filter((r) => {
      const ts = parseRecadoTimestamp(r);
      return Number.isFinite(ts) && ts >= minTs;
    })
    .sort((a, b) => parseRecadoTimestamp(a) - parseRecadoTimestamp(b));
}

export function getNextBannerRecadoWithin24h(
  recados: ChurchRecado[],
  nowMs: number = Date.now()
): ChurchRecado | null {
  const maxTs = nowMs + 24 * 60 * 60 * 1000;
  const candidates = recados
    .filter((r) => {
      if (!r.showBannerOnPlay) return false;
      const ts = parseRecadoTimestamp(r);
      // Only show upcoming events (not already ended; switch to evening service once morning passes!)
      return Number.isFinite(ts) && ts > nowMs && ts <= maxTs;
    })
    .sort((a, b) => parseRecadoTimestamp(a) - parseRecadoTimestamp(b));
  return candidates[0] || null;
}

export function getNextHighlightedRecadoWithin24h(
  recados: ChurchRecado[],
  nowMs: number = Date.now()
): ChurchRecado | null {
  const maxTs = nowMs + 24 * 60 * 60 * 1000;
  const candidates = recados
    .filter((r) => {
      const ts = parseRecadoTimestamp(r);
      return Number.isFinite(ts) && ts > nowMs && ts <= maxTs;
    })
    .sort((a, b) => parseRecadoTimestamp(a) - parseRecadoTimestamp(b));
  return candidates[0] || null;
}

export function getRecadoDayBannerText(
  recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>,
  nowMs: number = Date.now()
): string {
  const eventTs = parseRecadoTimestamp(recado);
  if (!Number.isFinite(eventTs)) return 'Culto em breve';
  const nowDate = new Date(nowMs);
  const eventDate = new Date(eventTs);
  const nowDay = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const evDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate()).getTime();
  const diffDays = Math.round((evDay - nowDay) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) {
    return eventTs > nowMs ? 'Hoje tem culto' : 'Culto acontecendo hoje';
  }
  if (diffDays === 1) return 'Amanhã tem culto';
  if (diffDays > 1 && diffDays <= 6) {
    const weekday = eventDate.toLocaleDateString('pt-BR', { weekday: 'long' });
    return weekday.charAt(0).toUpperCase() + weekday.slice(1);
  }
  return eventDate.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
  });
}

export function formatRecadoShortWeekday(
  recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>,
  nowMs: number = Date.now()
): string {
  const eventTs = parseRecadoTimestamp(recado);
  if (!Number.isFinite(eventTs)) return recado.timeStr || '';
  const nowDate = new Date(nowMs);
  const eventDate = new Date(eventTs);
  const nowDay = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const evDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate()).getTime();
  const diffDays = Math.round((evDay - nowDay) / (24 * 60 * 60 * 1000));

  let dayLabel = '';
  if (diffDays === 0) dayLabel = 'Hoje';
  else if (diffDays === 1) dayLabel = 'Amanhã';
  else {
    const wd = eventDate.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    dayLabel = wd.charAt(0).toUpperCase() + wd.slice(1);
  }
  return `${dayLabel} · ${recado.timeStr}`;
}

export function formatRecadoCountdown(
  recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>,
  nowMs: number = Date.now()
): string {
  const eventTs = parseRecadoTimestamp(recado);
  if (!Number.isFinite(eventTs)) return '';
  const diffMs = eventTs - nowMs;
  if (diffMs <= 0) return 'Começando agora';
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return `Faltam ${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (hours > 0) {
    return `Faltam ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}min`;
  }
  return `Faltam ${mins}min`;
}

export function normalizeRecadoCrop(input?: unknown): RecadoImageCrop {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ...DEFAULT_RECADO_CROP };
  }
  const obj = input as Record<string, unknown>;
  const zoomRaw = Number(obj.zoom);
  const posXRaw = Number(obj.posX);
  const posYRaw = Number(obj.posY);
  return {
    zoom: Number.isFinite(zoomRaw) ? Math.max(1, Math.min(2.5, Number(zoomRaw.toFixed(2)))) : 1,
    posX: Number.isFinite(posXRaw) ? Math.max(0, Math.min(100, Number(posXRaw.toFixed(1)))) : 50,
    posY: Number.isFinite(posYRaw) ? Math.max(0, Math.min(100, Number(posYRaw.toFixed(1)))) : 50,
  };
}

export function getRecadoCropImgStyle(crop?: RecadoImageCrop): {
  objectPosition: string;
  transform: string;
  transformOrigin: string;
} {
  const c = normalizeRecadoCrop(crop);
  return {
    objectPosition: `${c.posX}% ${c.posY}%`,
    transform: `scale(${c.zoom})`,
    transformOrigin: `${c.posX}% ${c.posY}%`,
  };
}

export function normalizeHexColor(input?: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  return undefined;
}

export function normalizeCalendarWeekdaySize(input?: unknown): number {
  const num = Number(input);
  if (!Number.isFinite(num)) return DEFAULT_CALENDAR_WEEKDAY_SIZE;
  return Math.max(60, Math.min(160, Math.round(num)));
}

export function getRecadoWeekdayLabel(
  recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>
): string {
  const eventTs = parseRecadoTimestamp(recado);
  if (!Number.isFinite(eventTs)) return 'Culto';
  const raw = new Date(eventTs).toLocaleDateString('pt-BR', { weekday: 'long' });
  // Strip "-feira" and capitalize only the first letter (e.g. "Quarta", "Domingo")
  const cleaned = raw.replace(/-feira$/i, '').trim().toLowerCase();
  if (!cleaned) return 'Culto';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function getRecadoWeekdayLowercase(
  recado: Pick<ChurchRecado, 'dateIso' | 'timeStr'>
): string {
  return getRecadoWeekdayLabel(recado);
}

export function formatRecadoGlassLabel(
  recado: Pick<ChurchRecado, 'prefixLabel' | 'title'>
): string {
  return [recado.prefixLabel?.trim(), recado.title?.trim()]
    .filter(Boolean)
    .join(' ');
}

export function buildRecadoPlaylistHref(recado: ChurchRecado): string {
  const norm = (v: string) =>
    (v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const target = recado.playlistTarget;
  if (target.kind === 'culto' && target.value?.trim()) {
    const valNorm = norm(target.value);
    if (valNorm.includes('harpa')) return '/busca?panel=harpa';
    if (valNorm.includes('ceia')) return '/busca?panel=ceia';
    return `/busca?panel=cultos&culto=${encodeURIComponent(target.value.trim())}`;
  }
  if (target.kind === 'style' && target.value?.trim()) {
    const valNorm = norm(target.value);
    if (valNorm.includes('harpa')) return '/busca?panel=harpa';
    if (valNorm === 'classic' || valNorm.includes('classico')) return '/busca?panel=classic';
    if (valNorm === 'animated' || valNorm.includes('animado')) return '/busca?panel=celebrate';
    if (valNorm === 'calm' || valNorm === 'pray' || valNorm.includes('orar')) return '/busca?panel=pray';
    return `/busca?panel=styles&style=${encodeURIComponent(target.value.trim())}`;
  }
  if (target.kind === 'recent') return '/busca?panel=recent';
  return '/busca?panel=cultos';
}

export function getTrackingClass(tracking?: RecadoTitleTracking): string {
  switch (tracking) {
    case 'tight':
      return 'tracking-[-0.03em]';
    case 'wide':
      return 'tracking-[0.06em]';
    case 'wider':
      return 'tracking-[0.12em]';
    default:
      return 'tracking-[0.01em]';
  }
}

export function normalizeRecadoItem(input: unknown, fallbackIndex = 0): ChurchRecado | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const obj = input as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 80) : '';
  const dateIso = typeof obj.dateIso === 'string' ? obj.dateIso.trim() : '';
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;

  const rawTime = typeof obj.timeStr === 'string' ? obj.timeStr.trim() : '19:00';
  const timeStr = /^\d{1,2}:\d{2}$/.test(rawTime)
    ? rawTime.padStart(5, '0')
    : '19:00';

  const rawUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
  const safeImageUrl =
    rawUrl && /^(https?:\/\/|\/|data:image\/)/i.test(rawUrl) ? rawUrl : '';

  const rawTarget =
    obj.playlistTarget && typeof obj.playlistTarget === 'object'
      ? (obj.playlistTarget as Record<string, unknown>)
      : {};
  const kind: RecadoPlaylistKind =
    rawTarget.kind === 'culto' ||
    rawTarget.kind === 'style' ||
    rawTarget.kind === 'recent' ||
    rawTarget.kind === 'all'
      ? rawTarget.kind
      : 'culto';

  const tracking: RecadoTitleTracking =
    obj.titleTracking === 'tight' ||
    obj.titleTracking === 'normal' ||
    obj.titleTracking === 'wide' ||
    obj.titleTracking === 'wider'
      ? obj.titleTracking
      : 'normal';

  const titleFontSizePx = Math.max(
    26,
    Math.min(72, Number(obj.titleFontSizePx) || 46)
  );
  const subtitleSizePx = Math.max(
    11,
    Math.min(28, Number(obj.subtitleSizePx) || 16)
  );

  const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
  const safeId =
    rawId && /^[a-zA-Z0-9_-]{2,80}$/.test(rawId)
      ? rawId
      : `rec-${dateIso}-${fallbackIndex}`;

  return {
    id: safeId,
    prefixLabel:
      typeof obj.prefixLabel === 'string'
        ? obj.prefixLabel.trim().slice(0, 40)
        : 'Culto de',
    title,
    serviceTypeMatch:
      typeof obj.serviceTypeMatch === 'string' && obj.serviceTypeMatch.trim()
        ? obj.serviceTypeMatch.trim().slice(0, 60)
        : `${typeof obj.prefixLabel === 'string' ? obj.prefixLabel.trim() : 'Culto de'} ${title}`.trim(),
    preacher:
      typeof obj.preacher === 'string' ? obj.preacher.trim().slice(0, 80) : '',
    dateIso,
    timeStr,
    imageUrl: safeImageUrl,
    showBannerOnPlay:
      typeof obj.showBannerOnPlay === 'boolean' ? obj.showBannerOnPlay : true,
    playlistTarget: {
      kind,
      value:
        typeof rawTarget.value === 'string'
          ? rawTarget.value.trim().slice(0, 80)
          : '',
    },
    palettePreset:
      typeof obj.palettePreset === 'string' &&
      RECADO_PALETTE_PRESETS.some((p) => p.id === obj.palettePreset)
        ? obj.palettePreset
        : 'avivamento',
    customBgColor: normalizeHexColor(obj.customBgColor),
    bannerCrop: obj.bannerCrop ? normalizeRecadoCrop(obj.bannerCrop) : undefined,
    calendarCrop: obj.calendarCrop ? normalizeRecadoCrop(obj.calendarCrop) : undefined,
    calendarWeekdaySize: normalizeCalendarWeekdaySize(obj.calendarWeekdaySize),
    titleFontSizePx,
    subtitleSizePx,
    titleTracking: tracking,
    notes:
      typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 240) : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

export function normalizeRecadosPayload(input: unknown): ChurchRecadosFile {
  const arr = Array.isArray(input)
    ? input
    : input &&
        typeof input === 'object' &&
        Array.isArray((input as { recados?: unknown }).recados)
      ? (input as { recados: unknown[] }).recados
      : [];

  const recados: ChurchRecado[] = [];
  arr.forEach((item, idx) => {
    const clean = normalizeRecadoItem(item, idx);
    if (clean) recados.push(clean);
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    recados: recados.slice(0, 80),
  };
}
