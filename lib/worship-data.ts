export type RelativeDateStyle = 'gravado' | 'publicado' | 'culto' | 'aovivo';
export type PlayerThemeMode = 'light' | 'dark';
export const GLOBAL_THEME_STORAGE_KEY = 'rec-music-theme-preference';
export const GLOBAL_THEME_CHANGE_EVENT = 'rec-music-theme-change';
export type WorshipStyleBucket =
  | 'classic'
  | 'contemporary'
  | 'harpa'
  | 'animated'
  | 'other';

export type WorshipRhythmLevel = 'calmo' | 'medio' | 'agitado';

export interface WorshipRhythmProfile {
  start: WorshipRhythmLevel;
  end: WorshipRhythmLevel;
}

export const RHYTHM_LEVEL_OPTIONS: {
  value: WorshipRhythmLevel;
  label: string;
  shortDesc: string;
}[] = [
  { value: 'calmo', label: 'Calmo', shortDesc: 'Adoração suave / introspectiva' },
  { value: 'medio', label: 'Médio', shortDesc: 'Crescente / congregacional' },
  { value: 'agitado', label: 'Agitado', shortDesc: 'Júbilo / celebração intensa' },
];

export interface MedleyTrack {
  id: string;
  number: string;
  title: string;
  artist: string;
  startSec: number;
  endSec: number;
  timeRangeLabel: string;
  lyrics: string[];
}

export interface CoverCropSetting {
  x: number;
  y: number;
  zoom: number;
}

export interface WorshipCoverCrops {
  hero?: CoverCropSetting;
  card?: CoverCropSetting;
  player?: CoverCropSetting;
}

export interface WorshipSession {
  id: string;
  slug: string;
  href?: string;
  isExample?: boolean;
  createdAt?: string;
  defaultTheme?: PlayerThemeMode;
  headerKicker?: string;
  headerBrand?: string;
  badgeLabel: string;
  titleParts: string[];
  recordedDate: string;
  recordedIsoDate?: string;
  relativeDateStyle?: RelativeDateStyle;
  recordedRelative: string;
  audioSrc: string;
  defaultDurationSec: number;
  waveformPeaks?: number[];
  tracks: MedleyTrack[];
  ministry: {
    kicker: string;
    name: string;
    role: string;
    imageUrl: string;
    bio: string;
  };
  coverCrops?: WorshipCoverCrops;
  styleCategory: {
    kicker: string;
    name: string;
    subtitle: string;
    imageUrl: string;
    description: string;
  };
  rhythm?: WorshipRhythmProfile;
  videoBroadcast: {
    enabled?: boolean;
    title: string;
    subtitle: string;
    badge: string;
    ctaText: string;
    timestampLabel: string;
    thumbnailUrl: string;
    videoUrl?: string;
    notes: string;
  };
}

export function getCoverCropStyle(
  crop?: CoverCropSetting | null,
  defaultPosition = '50% 18%'
): { objectPosition: string; transform?: string; transformOrigin?: string } {
  if (!crop) {
    return { objectPosition: defaultPosition };
  }
  const x = Number.isFinite(crop.x) ? Math.max(0, Math.min(100, crop.x)) : 50;
  const y = Number.isFinite(crop.y) ? Math.max(0, Math.min(100, crop.y)) : 20;
  const zoom = Number.isFinite(crop.zoom) ? Math.max(1, Math.min(2.5, crop.zoom)) : 1;
  return {
    objectPosition: `${x.toFixed(1)}% ${y.toFixed(1)}%`,
    ...(zoom > 1.01
      ? {
          transform: `scale(${zoom.toFixed(2)})`,
          transformOrigin: `${x.toFixed(1)}% ${y.toFixed(1)}%`,
        }
      : {}),
  };
}

export interface WorshipBackupFile {
  version: number;
  updatedAt: string;
  sessions: WorshipSession[];
}

export const STYLE_PRESETS: { value: string; label: string }[] = [
  { value: 'Clássico', label: 'Clássico' },
  { value: 'Contemporâneo', label: 'Contemporâneo' },
  { value: 'Harpa Cristã', label: 'Harpa Cristã' },
  { value: 'Animado', label: 'Animado' },
];

export const RELATIVE_DATE_STYLE_OPTIONS: {
  value: RelativeDateStyle;
  label: string;
  exampleToday: string;
}[] = [
  { value: 'gravado', label: 'Gravado', exampleToday: 'Gravado hoje / há X dias' },
  { value: 'publicado', label: 'Publicado', exampleToday: 'Publicado hoje / há X dias' },
  { value: 'culto', label: 'Culto', exampleToday: 'Culto de hoje / há X dias' },
  { value: 'aovivo', label: 'Ao vivo', exampleToday: 'Ao vivo hoje / há X dias' },
];

const PT_MONTHS: Record<string, number> = {
  janeiro: 0,
  jan: 0,
  fevereiro: 1,
  fev: 1,
  marco: 2,
  mar: 2,
  abril: 3,
  abr: 3,
  maio: 4,
  mai: 4,
  junho: 5,
  jun: 5,
  julho: 6,
  jul: 6,
  agosto: 7,
  ago: 7,
  setembro: 8,
  set: 8,
  outubro: 9,
  out: 9,
  novembro: 10,
  nov: 10,
  dezembro: 11,
  dez: 11,
};

const PT_MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function parseFlexibleDate(input?: string): Date | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;

  // ISO YYYY-MM-DD (local midnight)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    return new Date(y, m, d);
  }

  // DD/MM/YYYY
  const brMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (brMatch) {
    const d = Number(brMatch[1]);
    const m = Number(brMatch[2]) - 1;
    const y = Number(brMatch[3]);
    return new Date(y, m, d);
  }

  // "28 de Outubro de 2024"
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const ptMatch = /^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})$/.exec(normalized);
  if (ptMatch) {
    const d = Number(ptMatch[1]);
    const monthIdx = PT_MONTHS[ptMatch[2]];
    const y = Number(ptMatch[3]);
    if (monthIdx !== undefined) {
      return new Date(y, monthIdx, d);
    }
  }

  return null;
}

export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatPortugueseLongDate(input: string | Date): string {
  const d = input instanceof Date ? input : parseFlexibleDate(input);
  if (!d) return typeof input === 'string' ? input : '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = PT_MONTH_NAMES[d.getMonth()] || '';
  const year = d.getFullYear();
  return `${day} de ${month} de ${year}`;
}

export function getDateDiffDays(
  dateInput?: string,
  nowTimestamp?: number | null
): number | null {
  const target = parseFlexibleDate(dateInput);
  if (!target) return null;

  const refDate = nowTimestamp ? new Date(nowTimestamp) : new Date();
  const todayStart = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate()
  ).getTime();
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();

  return Math.round((todayStart - targetStart) / 86400000);
}

export function isWithinLastWeek(
  dateInput?: string,
  nowTimestamp?: number | null
): boolean {
  const diff = getDateDiffDays(dateInput, nowTimestamp);
  return diff !== null && diff >= 0 && diff <= 7;
}

export function classifyWorshipStyle(styleName?: string): WorshipStyleBucket {
  if (!styleName) return 'other';
  const norm = styleName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!norm) return 'other';
  if (norm.includes('harpa')) return 'harpa';
  if (norm.includes('classic')) return 'classic';
  if (norm.includes('contemporan')) return 'contemporary';
  if (norm.includes('animad') || norm.includes('alegre') || norm.includes('celebrac')) {
    return 'animated';
  }
  return 'other';
}

export function normalizeRhythmLevel(input?: unknown): WorshipRhythmLevel | null {
  if (typeof input !== 'string') return null;
  const norm = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (norm === 'calmo') return 'calmo';
  if (norm === 'medio') return 'medio';
  if (norm === 'agitado') return 'agitado';
  return null;
}

export function inferDefaultRhythmFromStyle(styleName?: string): WorshipRhythmProfile {
  const bucket = classifyWorshipStyle(styleName);
  if (bucket === 'animated') return { start: 'agitado', end: 'agitado' };
  if (bucket === 'classic' || bucket === 'harpa') {
    return { start: 'calmo', end: 'calmo' };
  }
  return { start: 'medio', end: 'medio' };
}

export function resolveSessionRhythm(
  session?: {
    styleCategory?: { name?: string };
    rhythm?: { start?: unknown; end?: unknown } | null;
  } | null
): WorshipRhythmProfile {
  const fallback = inferDefaultRhythmFromStyle(session?.styleCategory?.name);
  const start = normalizeRhythmLevel(session?.rhythm?.start) ?? fallback.start;
  const end = normalizeRhythmLevel(session?.rhythm?.end) ?? fallback.end;
  return { start, end };
}

export function formatRhythmLevelLabel(level: WorshipRhythmLevel): string {
  if (level === 'calmo') return 'Calmo';
  if (level === 'agitado') return 'Agitado';
  return 'Médio';
}

export function formatRhythmBadgeLabel(
  rhythm?: { start?: WorshipRhythmLevel; end?: WorshipRhythmLevel } | null
): string {
  if (!rhythm) return 'Médio';
  const start = rhythm.start || 'medio';
  const end = rhythm.end || start;
  if (start === end) return formatRhythmLevelLabel(start);
  return `${formatRhythmLevelLabel(start)} → ${formatRhythmLevelLabel(end)}`;
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function computeRelativeDateLabel(
  dateInput?: string,
  seedOrStyle: string = 'gravado',
  nowTimestamp?: number | null
): string {
  const diffDays = getDateDiffDays(dateInput, nowTimestamp);
  if (diffDays === null) return '';

  const seed = hashSeed(`${seedOrStyle}:${dateInput || ''}`);
  const pick = <T,>(options: T[]): T => options[seed % options.length];

  if (diffDays === 0) {
    return pick(['Gravado hoje', 'Culto de hoje', 'Publicado hoje', 'Ministração de hoje']);
  }

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    if (abs === 1) {
      return pick(['Agendado para amanhã', 'Culto amanhã', 'Transmissão amanhã']);
    }
    if (abs < 7) {
      return pick([
        `Em ${abs} dias`,
        `Daqui a ${abs} dias`,
        `Agendado para daqui a ${abs} dias`,
      ]);
    }
    if (abs < 30) {
      const w = Math.max(1, Math.floor(abs / 7));
      return `Daqui a ${w} ${w === 1 ? 'semana' : 'semanas'}`;
    }
    const m = Math.max(1, Math.round(abs / 30));
    return `Daqui a ${m} ${m === 1 ? 'mês' : 'meses'}`;
  }

  if (diffDays === 1) {
    return pick(['Gravado ontem', 'Culto de ontem', 'Ontem', 'Publicado ontem']);
  }

  if (diffDays === 7) {
    return pick(['Gravado há 1 semana', 'Há 1 semana', 'Culto há 7 dias']);
  }

  if (diffDays < 14) {
    return pick([
      `Gravado há ${diffDays} dias`,
      `Há ${diffDays} dias`,
      `Culto há ${diffDays} dias`,
      `Publicado há ${diffDays} dias`,
    ]);
  }

  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return pick([
      `Gravado há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`,
      `Há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`,
      `Culto há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`,
    ]);
  }

  if (diffDays < 365) {
    const months = Math.max(1, Math.floor(diffDays / 30));
    return pick([
      `Gravado há ${months} ${months === 1 ? 'mês' : 'meses'}`,
      `Há ${months} ${months === 1 ? 'mês' : 'meses'}`,
      `Publicado há ${months} ${months === 1 ? 'mês' : 'meses'}`,
    ]);
  }

  const years = Math.max(1, Math.floor(diffDays / 365));
  return pick([
    `Gravado há ${years} ${years === 1 ? 'ano' : 'anos'}`,
    `Há ${years} ${years === 1 ? 'ano' : 'anos'}`,
    `Culto há ${years} ${years === 1 ? 'ano' : 'anos'}`,
  ]);
}

export function formatBrandName(brand?: string): string {
  const cleaned = (brand || '').trim();
  if (!cleaned || cleaned === 'REC Music.') return 'REC Music';
  return cleaned;
}

export const WORSHIP_SESSION: WorshipSession = {
  id: 'sessao-avivamento-28-out-2024',
  slug: 'exemplo-tudo-e-perda',
  isExample: true,
  defaultTheme: 'light',
  createdAt: '2024-10-28T20:00:00.000Z',
  headerKicker: 'GRAVAÇÃO AO VIVO',
  headerBrand: 'REC Music',
  badgeLabel: 'Culto de Avivamento',
  titleParts: ['TUDO É PERDA', 'É ELE', 'PORQUE ELE VIVE'],
  recordedDate: '28 de Outubro de 2024',
  recordedIsoDate: '2024-10-28',
  relativeDateStyle: 'gravado',
  recordedRelative: 'Gravado há 2 anos',
  audioSrc: '/audio/sessao-louvor.mp3',
  defaultDurationSec: 617,
  tracks: [
    {
      id: 'track-1',
      number: '01',
      title: 'Tudo é Perda',
      artist: 'Ministério Zoe • Rafael Bicudo',
      startSec: 0,
      endSec: 216,
      timeRangeLabel: '00:00 - 03:36',
      lyrics: [
        '"Tudo é perda, comparado ao valor de conhecer a Ti, Jesus.',
        'E o meu coração queima outra vez no Teu Santo Altar..."',
      ],
    },
    {
      id: 'track-2',
      number: '02',
      title: 'É Ele',
      artist: 'Morada • Brunão Morada',
      startSec: 217,
      endSec: 412,
      timeRangeLabel: '03:37 - 06:52',
      lyrics: [
        '"É Ele quem acalma o mar, é Ele quem perdoa os meus pecados.',
        'Digno de glória e honra pelos séculos dos séculos..."',
      ],
    },
    {
      id: 'track-3',
      number: '03',
      title: 'Porque Ele Vive',
      artist: 'William & Gloria Gaither • Harpa Cristã',
      startSec: 413,
      endSec: 618,
      timeRangeLabel: '06:53 - 10:17',
      lyrics: [
        '"Deus enviou Seu Filho amado para morrer no meu lugar.',
        'Na cruz pagou por meus pecados, mas o sepulcro vazio está..."',
      ],
    },
  ],
  ministry: {
    kicker: 'MINISTRAÇÃO',
    name: 'Sarah Oliveira',
    role: 'Voz & Teclado',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBrYtOncJk0pf3XpDtV--FthRVFsbbQSB96hm6uShpCgsRveBq0PVCcvQPgzuwzx_EPqDYPcXDXLw3K6XKEec7LJOiIzr-KfbCX65_tjObbIhsm4XoBlr4KFSLilhVO-MLW4N6W2t3GQy01RTI2Rah0btEIsb7m-QeF4bLyXORRO8YRQN7m_tNgqlUqjW8OPtKaTphwJaa1J-GBsoyXsNt49eYlge77QNHmwmvX5Ig',
    bio: 'Condução espontânea de louvor gravada ao vivo no Culto de Avivamento, unindo piano, voz congregacional e momentos de intercessão.',
  },
  styleCategory: {
    kicker: 'ESTILO & RAIZ',
    name: 'Contemporânea',
    subtitle: 'Adoração Congregacional',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuD6swE3RZOZ4hAaUknS-vdPHcaNsnFx2IRdhbSGS_6GY7xIRttQSOmo2aN85tLmXmvBv5SUJbpsjDNb_XW_LkFGrZBHlQbsrGQdipgZsfhbCPT8yCH-l7uZ9sr3JLp_euLnefuI0mh7fWf7RieyBUjj9Qmp9jYZgovymRB9z81faazR_Mx3Majt-8fvgwBtD8BM5FQmlh8vwXD9AOhVbxHOI26O5yc9Yifpsji3uUw',
    description:
      'Medley contínuo com transições em tempo real, dinâmicas orgânicas de banda e participação da igreja local.',
  },
  videoBroadcast: {
    enabled: true,
    title: 'Culto em Vídeo',
    subtitle: 'Disponível no canal oficial',
    badge: 'TRANSMISSÃO AO VIVO',
    ctaText: 'Ir direto para o momento do louvor',
    timestampLabel: 'Início em 24:15',
    thumbnailUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBQMBhQdPwHT3VEXWXKk-aiQs4_riYJr8y_xNxS3zCX5jGZL0mlyZuYxfETt0BADjGjlKjRYA_hEFtadzEW5UNffrUdvcvqf9xfTy_eln_h5Tqm7jSenZr96WCSWUyxJwAH2JdUu-RRI3SnKmprBNg-JnYD9ekit6a_-l9UyotYFKtn_v-KL0E_Dtz2vJ4aKfeOAwr9B1nhRaRknG1zzY16vbCf1AG3EXoHRdZ7Zws',
    notes:
      'A captura de áudio (10:17) corresponde ao bloco integral de ministração exibido a partir de 24:15 na transmissão oficial.',
  },
};

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseTimeToSec(value: string): number {
  const cleaned = value.trim();
  if (!cleaned) return 0;
  const parts = cleaned.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return parts[0] ?? 0;
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function getMinistrySlug(name?: string): string {
  return slugify((name || 'ministro').trim()) || 'ministro';
}

