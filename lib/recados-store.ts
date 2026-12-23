import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ChurchRecadosFile,
  DEFAULT_GITHUB_RECADOS_URL,
  normalizeRecadosPayload,
} from './recados-types';

const LOCAL_DATA_FILE = path.join(process.cwd(), 'data', 'recados.json');
const TMP_DATA_FILE = path.join(os.tmpdir(), 'rec-music-recados.json');
const REMOTE_CACHE_TTL_MS = 30 * 1000;

let cachedRemote: { data: ChurchRecadosFile; fetchedAt: number } | null = null;

export function getGithubRecadosUrl(): string {
  const envUrl = (process.env.GITHUB_RECADOS_URL || '').trim();
  if (envUrl && /^https:\/\/raw\.githubusercontent\.com\//i.test(envUrl)) {
    return envUrl;
  }
  return DEFAULT_GITHUB_RECADOS_URL;
}

export function invalidateRecadosCache(): void {
  cachedRemote = null;
}

export function readLocalRecadosFile(): ChurchRecadosFile | null {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as unknown;
        return normalizeRecadosPayload(parsed);
      }
    } catch {
      // Try next file location
    }
  }
  return null;
}

export function writeLocalRecadosFile(payload: ChurchRecadosFile): boolean {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
      return filePath === LOCAL_DATA_FILE;
    } catch {
      // Fallback to /tmp if project dir is read-only
    }
  }
  return false;
}

export async function listRemoteChurchRecados(
  options?: { forceFresh?: boolean }
): Promise<ChurchRecadosFile> {
  const now = Date.now();
  if (
    !options?.forceFresh &&
    cachedRemote &&
    now - cachedRemote.fetchedAt < REMOTE_CACHE_TTL_MS
  ) {
    return cachedRemote.data;
  }

  const localFallback = readLocalRecadosFile();
  const remoteUrl = getGithubRecadosUrl();

  try {
    const res = await fetch(remoteUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5500),
    });

    if (res.ok) {
      const json = (await res.json()) as unknown;
      const normalized = normalizeRecadosPayload(json);
      // If remote is valid, cache & return it
      cachedRemote = { data: normalized, fetchedAt: now };
      return normalized;
    }
  } catch {
    // Remote recados.json may not exist on GitHub yet — fall back cleanly
  }

  if (localFallback) {
    return localFallback;
  }

  return {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    recados: [],
  };
}
