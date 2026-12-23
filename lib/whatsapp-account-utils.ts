export type AccountPerfMode = 'auto' | 'lite' | 'ultra';
export type AccountThemeMode = 'light' | 'dark';

export interface AccountSettingsPayload {
  preferredSingers?: string[];
  perfMode?: AccountPerfMode;
  themeMode?: AccountThemeMode;
  onboardingDone?: boolean;
}

export const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{3,80}$/;

export function normalizePhoneDigits(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  // Normalize Brazilian numbers typed without DDI (10 or 11 digits) to include 55
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function isValidPhoneDigits(digits: string): boolean {
  return /^\d{10,15}$/.test(digits);
}

export function phoneToAccountId(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (!isValidPhoneDigits(digits)) return '';
  return `wa-${digits}`;
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (!digits) return '';

  // Brazilian format: 55 + 2-digit DDD + 8 or 9 digit number
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    const local = digits.slice(2);
    const ddd = local.slice(0, 2);
    const rest = local.slice(2);
    if (rest.length === 9) {
      return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
    }
    if (rest.length === 8) {
      return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
    }
  }

  return `+${digits}`;
}

export function formatPhoneInputMask(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '').slice(0, 15);
  if (!digits) return '';

  // If user pasted with +55 / 55 prefix and Brazilian length
  if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) {
    return formatPhoneDisplay(digits);
  }

  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return `+${digits}`;
}

export function sanitizeAccountSettings(input: unknown): AccountSettingsPayload {
  const out: AccountSettingsPayload = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return out;
  }
  const obj = input as Record<string, unknown>;

  if (Array.isArray(obj.preferredSingers)) {
    const cleaned = Array.from(
      new Set(
        obj.preferredSingers
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim().slice(0, 80))
          .filter(Boolean)
      )
    ).slice(0, 100);
    out.preferredSingers = cleaned;
  }

  if (
    obj.perfMode === 'auto' ||
    obj.perfMode === 'lite' ||
    obj.perfMode === 'ultra'
  ) {
    out.perfMode = obj.perfMode;
  }

  if (obj.themeMode === 'light' || obj.themeMode === 'dark') {
    out.themeMode = obj.themeMode;
  }

  if (typeof obj.onboardingDone === 'boolean') {
    out.onboardingDone = obj.onboardingDone;
  }

  return out;
}
