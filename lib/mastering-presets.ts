export interface MasteringParams {
  /** Sub-graves / Peso (60 Hz shelf, -12 to +12 dB) */
  weight: number;
  /** Graves / Corpo (180 Hz peaking, -12 to +12 dB) */
  body: number;
  /** Médios-graves / Calor (480 Hz peaking, -12 to +12 dB) */
  warmth: number;
  /** Voz / Clareza (1800 Hz peaking, -12 to +12 dB) */
  clarity: number;
  /** Presença / Brilho (4800 Hz peaking, -12 to +12 dB) */
  presence: number;
  /** Ar / Agudos (11000 Hz shelf, -12 to +12 dB) */
  air: number;
  /** Firmeza / Compressão (0 to 100%) */
  firmness: number;
  /** Saturação / Encorpamento quente (0 to 100%) */
  analogDrive: number;
  /** Ambiência / Reverb leve de igreja (0 to 50%) */
  ambience: number;
  /** Volume Final / Potência (-6 to +10 dB) */
  loudnessDb: number;
  /** Teto de Proteção / Limiter (-3 to 0 dB) */
  ceilingDb: number;
}

export interface MasteringPreset {
  id: string;
  name: string;
  singerName: string;
  description?: string;
  params: MasteringParams;
  isBuiltin?: boolean;
  updatedAt: string;
}

export const MASTERING_PRESETS_STORAGE_KEY = 'rec-music-mastering-presets-v1';

export const DEFAULT_MASTERING_PARAMS: MasteringParams = {
  weight: 1.5,
  body: 1.0,
  warmth: -1.0,
  clarity: 2.0,
  presence: 1.8,
  air: 1.5,
  firmness: 38,
  analogDrive: 18,
  ambience: 8,
  loudnessDb: 2.5,
  ceilingDb: -0.5,
};

export const BUILTIN_MASTERING_PRESETS: MasteringPreset[] = [
  {
    id: 'builtin-culto-equilibrado',
    name: 'Culto Equilibrado',
    singerName: 'Geral / Igreja',
    description: 'Voz limpa na frente, grave macio e brilho natural de culto ao vivo.',
    isBuiltin: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    params: { ...DEFAULT_MASTERING_PARAMS },
  },
  {
    id: 'builtin-voz-feminina-brilho',
    name: 'Voz Suave & Brilho',
    singerName: 'Voz Feminina',
    description: 'Reduz excesso de grave abafado e destaca clareza e ar sem aspereza.',
    isBuiltin: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    params: {
      weight: 0.5,
      body: -0.5,
      warmth: -1.5,
      clarity: 2.8,
      presence: 2.2,
      air: 2.5,
      firmness: 42,
      analogDrive: 12,
      ambience: 10,
      loudnessDb: 2.8,
      ceilingDb: -0.5,
    },
  },
  {
    id: 'builtin-voz-masculina-peso',
    name: 'Voz Grave & Firmeza',
    singerName: 'Voz Masculina',
    description: 'Mantém o corpo natural, controla embolado e dá presença firme.',
    isBuiltin: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    params: {
      weight: 2.2,
      body: 1.5,
      warmth: -2.0,
      clarity: 2.4,
      presence: 1.6,
      air: 1.2,
      firmness: 46,
      analogDrive: 22,
      ambience: 7,
      loudnessDb: 3.0,
      ceilingDb: -0.5,
    },
  },
  {
    id: 'builtin-adoracao-intima',
    name: 'Adoração Intimista',
    singerName: 'Espontâneo / Altar',
    description: 'Mais calor, ambiência delicada e dinâmica preservada para oração.',
    isBuiltin: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    params: {
      weight: 2.0,
      body: 1.5,
      warmth: 0.5,
      clarity: 1.2,
      presence: 1.0,
      air: 2.0,
      firmness: 25,
      analogDrive: 20,
      ambience: 16,
      loudnessDb: 1.8,
      ceilingDb: -0.7,
    },
  },
];

export const FLAT_MASTERING_PARAMS: MasteringParams = {
  weight: 0,
  body: 0,
  warmth: 0,
  clarity: 0,
  presence: 0,
  air: 0,
  firmness: 0,
  analogDrive: 0,
  ambience: 0,
  loudnessDb: 0,
  ceilingDb: -0.3,
};

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num * 10) / 10));
}

export function sanitizeMasteringParams(
  raw?: Partial<MasteringParams> | null
): MasteringParams {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MASTERING_PARAMS };
  return {
    weight: clamp(raw.weight, -12, 12, DEFAULT_MASTERING_PARAMS.weight),
    body: clamp(raw.body, -12, 12, DEFAULT_MASTERING_PARAMS.body),
    warmth: clamp(raw.warmth, -12, 12, DEFAULT_MASTERING_PARAMS.warmth),
    clarity: clamp(raw.clarity, -12, 12, DEFAULT_MASTERING_PARAMS.clarity),
    presence: clamp(raw.presence, -12, 12, DEFAULT_MASTERING_PARAMS.presence),
    air: clamp(raw.air, -12, 12, DEFAULT_MASTERING_PARAMS.air),
    firmness: clamp(raw.firmness, 0, 100, DEFAULT_MASTERING_PARAMS.firmness),
    analogDrive: clamp(raw.analogDrive, 0, 100, DEFAULT_MASTERING_PARAMS.analogDrive),
    ambience: clamp(raw.ambience, 0, 50, DEFAULT_MASTERING_PARAMS.ambience),
    loudnessDb: clamp(raw.loudnessDb, -6, 10, DEFAULT_MASTERING_PARAMS.loudnessDb),
    ceilingDb: clamp(raw.ceilingDb, -3, 0, DEFAULT_MASTERING_PARAMS.ceilingDb),
  };
}

export function readCustomMasteringPresets(): MasteringPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MASTERING_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MasteringPreset =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as MasteringPreset).id === 'string' &&
              typeof (item as MasteringPreset).name === 'string'
          )
      )
      .map((item) => ({
        id: item.id,
        name: item.name.trim().slice(0, 60),
        singerName: (item.singerName || '').trim().slice(0, 60),
        description: (item.description || '').trim().slice(0, 160),
        params: sanitizeMasteringParams(item.params),
        isBuiltin: false,
        updatedAt: item.updatedAt || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function saveCustomMasteringPresets(presets: MasteringPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = presets
      .filter((p) => !p.isBuiltin)
      .map((p) => ({
        ...p,
        name: p.name.trim().slice(0, 60),
        singerName: p.singerName.trim().slice(0, 60),
        description: (p.description || '').trim().slice(0, 160),
        params: sanitizeMasteringParams(p.params),
      }));
    localStorage.setItem(MASTERING_PRESETS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
}

export function getAllMasteringPresets(): MasteringPreset[] {
  return [...readCustomMasteringPresets(), ...BUILTIN_MASTERING_PRESETS];
}
