import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  WorshipSession,
  WorshipBackupFile,
  WORSHIP_SESSION,
  parseFlexibleDate,
  parseTimeToSec,
  slugify,
  normalizeRhythmLevel,
  computeRelativeDateLabel,
} from './worship-data';

const PUBLIC_BACKUP_FILENAME = 'louvores.json';
const DEFAULT_GITHUB_LOUVORES_URL =
  'https://raw.githubusercontent.com/matheuskauaa/reporecmus/refs/heads/main/louvores.json';
const GITHUB_CACHE_TTL_MS = 10_000;

interface RemoteBackupCacheEntry {
  url: string;
  fetchedAt: number;
  backup: WorshipBackupFile;
}

let remoteBackupCache: RemoteBackupCacheEntry | null = null;
let inflightRemoteBackupFetch: Promise<WorshipBackupFile> | null = null;

export function getGithubLouvoresUrl(): string {
  const configured = process.env.GITHUB_LOUVORES_URL?.trim();
  return configured || DEFAULT_GITHUB_LOUVORES_URL;
}

export function invalidateRemoteBackupCache(): void {
  remoteBackupCache = null;
}

const LOCAL_STORAGE_ROOT = path.join(process.cwd(), 'storage');
const TMP_STORAGE_ROOT = path.join(os.tmpdir(), 'rec-music-storage');

function getReadableStorageRoots(): string[] {
  if (LOCAL_STORAGE_ROOT === TMP_STORAGE_ROOT) {
    return [LOCAL_STORAGE_ROOT];
  }
  return [LOCAL_STORAGE_ROOT, TMP_STORAGE_ROOT];
}

function resolveWritableStorageRoot(): string {
  for (const candidate of [LOCAL_STORAGE_ROOT, TMP_STORAGE_ROOT]) {
    try {
      fs.mkdirSync(path.join(candidate, 'posts'), { recursive: true });
      fs.mkdirSync(path.join(candidate, 'html'), { recursive: true });
      fs.mkdirSync(path.join(candidate, 'uploads'), { recursive: true });
      return candidate;
    } catch {
      // Try next writable candidate (e.g., /tmp on read-only serverless hosts like Netlify)
    }
  }
  return TMP_STORAGE_ROOT;
}

export function getUploadsDir(): string {
  return path.join(resolveWritableStorageRoot(), 'uploads');
}

export function resolveMediaFilePath(filename: string): string | null {
  if (!isValidMediaFilename(filename)) return null;
  for (const root of getReadableStorageRoots()) {
    const candidate = path.join(root, 'uploads', filename);
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore unreadable path
    }
  }
  return null;
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9-]+$/.test(slug) && slug.length > 0 && slug.length <= 100;
}

export function isValidMediaFilename(filename: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(filename) && !filename.includes('..');
}

function parseStandaloneHtmlEntry(
  htmlContent: string,
  fallbackSlug: string,
  href: string,
  mtimeIso: string
): WorshipSession | null {
  try {
    const metaMatch =
      /<script[^>]*id=["']rec-session-meta["'][^>]*>([\s\S]*?)<\/script>/i.exec(
        htmlContent
      );
    if (metaMatch?.[1]) {
      const parsed = JSON.parse(metaMatch[1].replace(/<\\\//g, '</')) as {
        slug?: string;
        badgeLabel?: string;
        titleParts?: string[];
        recordedDate?: string;
        recordedIsoDate?: string;
        defaultDurationSec?: number;
        audioSrc?: string;
        ministry?: WorshipSession['ministry'];
        styleCategory?: WorshipSession['styleCategory'];
        trackCount?: number;
        defaultTheme?: 'light' | 'dark';
      };

      const slug = parsed.slug || fallbackSlug;
      if (slug.toLowerCase().includes('criar')) return null;

      return {
        ...WORSHIP_SESSION,
        id: `html-${slug}`,
        slug,
        href,
        isExample: false,
        createdAt: mtimeIso,
        defaultTheme: parsed.defaultTheme || 'light',
        badgeLabel: parsed.badgeLabel || 'Culto de Adoração',
        titleParts:
          parsed.titleParts && parsed.titleParts.length > 0
            ? parsed.titleParts
            : [slug.replace(/-/g, ' ').toUpperCase()],
        recordedDate: parsed.recordedDate || 'Recente',
        recordedIsoDate: parsed.recordedIsoDate || '',
        recordedRelative: '',
        audioSrc: parsed.audioSrc || '',
        defaultDurationSec: parsed.defaultDurationSec || 180,
        tracks: Array.from({ length: parsed.trackCount || 1 }, (_, i) => ({
          id: `t-${i}`,
          number: String(i + 1).padStart(2, '0'),
          title: parsed.titleParts?.[i] || parsed.titleParts?.[0] || 'Louvor',
          artist: parsed.ministry?.name || 'Ministério',
          startSec: 0,
          endSec: parsed.defaultDurationSec || 180,
          timeRangeLabel: '00:00',
          lyrics: [],
        })),
        ministry: parsed.ministry || WORSHIP_SESSION.ministry,
        styleCategory: parsed.styleCategory || WORSHIP_SESSION.styleCategory,
      };
    }

    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(htmlContent);
    const rawTitle = (titleMatch?.[1] || fallbackSlug)
      .split('—')[0]
      .trim();
    const titleParts = rawTitle
      .split('+')
      .map((s) => s.trim())
      .filter(Boolean);

    const modalMatch = /const\s+MODAL_DATA\s*=\s*(\{[\s\S]*?\});/m.exec(htmlContent);
    let singerName = 'Ministração';
    let styleName = 'Adoração';
    if (modalMatch?.[1]) {
      try {
        const md = JSON.parse(modalMatch[1]) as {
          ministry?: { title?: string };
          style?: { title?: string };
        };
        if (md.ministry?.title) singerName = md.ministry.title;
        if (md.style?.title) styleName = md.style.title;
      } catch {
        // Ignore partial match
      }
    }

    const relDateMatch = /id=["']relative-date-text["'][^>]*data-date=["']([^"']*)["']/i.exec(
      htmlContent
    );
    const styleMetaMatch = /<meta[^>]*name=["']rec-worship-style["'][^>]*content=["']([^"']*)["']/i.exec(
      htmlContent
    );
    const singerMetaMatch = /<meta[^>]*name=["']rec-worship-singer["'][^>]*content=["']([^"']*)["']/i.exec(
      htmlContent
    );

    const imgRegex = /<img[^>]*src=["']([^"']+)["'][^>]*>/gi;
    const imgs: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = imgRegex.exec(htmlContent)) !== null) {
      if (m[1]) imgs.push(m[1]);
    }

    const totalElMatch =
      /id=["']player-time-total["'][^>]*>\s*([0-9]{1,3}:[0-9]{2})\s*</i.exec(
        htmlContent
      );
    const parsedDur = totalElMatch?.[1] ? parseTimeToSec(totalElMatch[1]) : 0;

    return {
      ...WORSHIP_SESSION,
      id: `html-${fallbackSlug}`,
      slug: fallbackSlug,
      href,
      isExample: false,
      createdAt: mtimeIso,
      titleParts: titleParts.length > 0 ? titleParts : [fallbackSlug.toUpperCase()],
      recordedDate: relDateMatch?.[1] || 'Recente',
      recordedIsoDate: relDateMatch?.[1] || '',
      recordedRelative: '',
      defaultDurationSec: parsedDur > 0 ? parsedDur : WORSHIP_SESSION.defaultDurationSec,
      ministry: {
        ...WORSHIP_SESSION.ministry,
        name: singerMetaMatch?.[1] || singerName,
        imageUrl: imgs[0] || WORSHIP_SESSION.ministry.imageUrl,
      },
      styleCategory: {
        ...WORSHIP_SESSION.styleCategory,
        name: styleMetaMatch?.[1] || styleName,
        imageUrl: imgs[1] || imgs[0] || WORSHIP_SESSION.styleCategory.imageUrl,
      },
    };
  } catch {
    return null;
  }
}

function collectPublicHtmlFiles(dir: string, depth = 0): string[] {
  if (depth > 2) return [];
  const results: string[] = [];
  try {
    if (!fs.existsSync(dir)) return [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'assets' && depth === 0) continue;
        results.push(...collectPublicHtmlFiles(full, depth + 1));
      } else if (
        entry.isFile() &&
        entry.name.toLowerCase().endsWith('.html') &&
        !entry.name.toLowerCase().includes('criar')
      ) {
        results.push(full);
      }
    }
  } catch {
    // Gracefully skip unreadable directories in serverless/read-only deployments
  }
  return results;
}

export function listSavedPosts(): WorshipSession[] {
  const posts: WorshipSession[] = [];
  const seenSlugs = new Set<string>();

  for (const root of getReadableStorageRoots()) {
    const postsDir = path.join(root, 'posts');
    try {
      if (!fs.existsSync(postsDir)) continue;
      const files = fs.readdirSync(postsDir).filter((f) => f.endsWith('.json'));
      for (const file of files) {
        try {
          const raw = fs.readFileSync(path.join(postsDir, file), 'utf-8');
          const parsed = JSON.parse(raw) as WorshipSession;
          if (
            parsed &&
            parsed.slug &&
            !parsed.slug.toLowerCase().includes('criar') &&
            !seenSlugs.has(parsed.slug)
          ) {
            seenSlugs.add(parsed.slug);
            posts.push({
              ...parsed,
              href: `/p/${parsed.slug}`,
            });
          }
        } catch {
          // Skip malformed JSON files
        }
      }
    } catch {
      // Skip inaccessible storage directory
    }
  }

  posts.sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });

  return posts;
}

export function listAllPostsWithExample(): WorshipSession[] {
  const saved = listSavedPosts();
  const examplePost: WorshipSession = {
    ...WORSHIP_SESSION,
    href: `/p/${WORSHIP_SESSION.slug}`,
  };
  return [...saved, examplePost];
}

export function getSessionSortTimestamp(session: WorshipSession): number {
  const isoOrText = session.recordedIsoDate || session.recordedDate;
  const parsed = parseFlexibleDate(isoOrText);
  if (parsed) return parsed.getTime();
  if (session.createdAt) {
    const t = new Date(session.createdAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

export function normalizeWorshipSession(
  raw: Partial<WorshipSession>,
  fallbackIndex = 0
): WorshipSession | null {
  if (!raw || typeof raw !== 'object') return null;

  const titleParts =
    Array.isArray(raw.titleParts) && raw.titleParts.length > 0
      ? raw.titleParts.map((t) => String(t).trim()).filter(Boolean)
      : raw.tracks && raw.tracks.length > 0
      ? raw.tracks.map((t) => String(t.title || '').trim()).filter(Boolean)
      : [];

  if (titleParts.length === 0 && !raw.slug) return null;

  const cleanSlug =
    slugify(raw.slug || titleParts.join('-') || `louvor-${fallbackIndex + 1}`) ||
    `louvor-${Date.now()}-${fallbackIndex + 1}`;
  if (cleanSlug.includes('criar')) return null;

  const normalizedTracks =
    Array.isArray(raw.tracks) && raw.tracks.length > 0
      ? raw.tracks.map((t, idx) => ({
          id: String(t.id || `track-${idx + 1}`),
          number: String(t.number || String(idx + 1).padStart(2, '0')),
          title: String(t.title || titleParts[idx] || titleParts[0] || `Louvor ${idx + 1}`),
          artist: String(t.artist || raw.ministry?.name || 'Ministério'),
          startSec: Number.isFinite(Number(t.startSec)) ? Math.max(0, Number(t.startSec)) : 0,
          endSec: Number.isFinite(Number(t.endSec)) ? Math.max(0, Number(t.endSec)) : 0,
          timeRangeLabel: String(t.timeRangeLabel || '00:00 - 00:00'),
          lyrics: Array.isArray(t.lyrics) ? t.lyrics.map((l) => String(l)) : [],
        }))
      : [
          {
            id: 'track-1',
            number: '01',
            title: titleParts[0] || cleanSlug.toUpperCase(),
            artist: raw.ministry?.name || 'Ministério',
            startSec: 0,
            endSec: Number(raw.defaultDurationSec) || 0,
            timeRangeLabel: '00:00',
            lyrics: [],
          },
        ];

  const rawStartRhythm = normalizeRhythmLevel(raw.rhythm?.start);
  const rawEndRhythm = normalizeRhythmLevel(raw.rhythm?.end);
  const normalizedRhythm =
    rawStartRhythm || rawEndRhythm
      ? {
          start: rawStartRhythm ?? rawEndRhythm ?? 'medio',
          end: rawEndRhythm ?? rawStartRhythm ?? 'medio',
        }
      : undefined;

  const sanitizeCrop = (c?: { x?: unknown; y?: unknown; zoom?: unknown }) => {
    if (!c || typeof c !== 'object') return undefined;
    const x = Number(c.x);
    const y = Number(c.y);
    const zoom = Number(c.zoom);
    if (!Number.isFinite(x) && !Number.isFinite(y) && !Number.isFinite(zoom)) {
      return undefined;
    }
    return {
      x: Number.isFinite(x) ? Math.max(0, Math.min(100, Math.round(x * 10) / 10)) : 50,
      y: Number.isFinite(y) ? Math.max(0, Math.min(100, Math.round(y * 10) / 10)) : 20,
      zoom: Number.isFinite(zoom)
        ? Math.max(1, Math.min(2.5, Math.round(zoom * 100) / 100))
        : 1,
    };
  };

  const heroCrop = sanitizeCrop(raw.coverCrops?.hero);
  const cardCrop = sanitizeCrop(raw.coverCrops?.card);
  const playerCrop = sanitizeCrop(raw.coverCrops?.player);
  const normalizedCoverCrops =
    heroCrop || cardCrop || playerCrop
      ? {
          ...(heroCrop ? { hero: heroCrop } : {}),
          ...(cardCrop ? { card: cardCrop } : {}),
          ...(playerCrop ? { player: playerCrop } : {}),
        }
      : undefined;

  return {
    id: String(raw.id || `session-${cleanSlug}`),
    slug: cleanSlug,
    href: `/p/${cleanSlug}`,
    isExample: false,
    createdAt: raw.createdAt || new Date().toISOString(),
    defaultTheme: raw.defaultTheme === 'dark' ? 'dark' : 'light',
    headerKicker: raw.headerKicker || 'GRAVAÇÃO AO VIVO',
    headerBrand:
      !raw.headerBrand || raw.headerBrand.trim() === 'REC Music.'
        ? 'REC Music'
        : raw.headerBrand.trim(),
    badgeLabel: raw.badgeLabel || 'Culto de Adoração',
    titleParts: titleParts.length > 0 ? titleParts : [cleanSlug.toUpperCase()],
    recordedDate: raw.recordedDate || 'Recente',
    recordedIsoDate: raw.recordedIsoDate || '',
    relativeDateStyle: 'gravado',
    recordedRelative:
      computeRelativeDateLabel(
        raw.recordedIsoDate || raw.recordedDate || raw.createdAt || '',
        cleanSlug
      ) || 'Gravado recentemente',
    audioSrc: String(raw.audioSrc || ''),
    defaultDurationSec:
      Number.isFinite(Number(raw.defaultDurationSec)) && Number(raw.defaultDurationSec) >= 0
        ? Number(raw.defaultDurationSec)
        : 0,
    tracks: normalizedTracks,
    ministry: {
      kicker: raw.ministry?.kicker || 'MINISTRAÇÃO',
      name: raw.ministry?.name || 'Ministério de Louvor',
      role: raw.ministry?.role || 'Voz & Instrumentos',
      imageUrl: raw.ministry?.imageUrl || '',
      bio: raw.ministry?.bio || '',
    },
    ...(normalizedCoverCrops ? { coverCrops: normalizedCoverCrops } : {}),
    styleCategory: {
      kicker: raw.styleCategory?.kicker || 'ESTILO & RAIZ',
      name: raw.styleCategory?.name || 'Contemporâneo',
      subtitle: raw.styleCategory?.subtitle || 'Adoração Congregacional',
      imageUrl: raw.styleCategory?.imageUrl || '',
      description: raw.styleCategory?.description || '',
    },
    ...(normalizedRhythm ? { rhythm: normalizedRhythm } : {}),
    videoBroadcast: {
      enabled: raw.videoBroadcast?.enabled !== false,
      title: raw.videoBroadcast?.title || 'Culto em Vídeo',
      subtitle: raw.videoBroadcast?.subtitle || 'Disponível no canal oficial',
      badge: raw.videoBroadcast?.badge || 'TRANSMISSÃO AO VIVO',
      ctaText: raw.videoBroadcast?.ctaText || 'Ir direto para o momento do louvor',
      timestampLabel: raw.videoBroadcast?.timestampLabel || 'Início em 00:00',
      thumbnailUrl: raw.videoBroadcast?.thumbnailUrl || '',
      videoUrl: raw.videoBroadcast?.videoUrl || undefined,
      notes: raw.videoBroadcast?.notes || '',
    },
  };
}

export function getPublicBackupFilePath(): string {
  return path.join(process.cwd(), 'public', PUBLIC_BACKUP_FILENAME);
}

export function parseBackupPayload(rawJson: unknown): WorshipSession[] {
  const list = Array.isArray(rawJson)
    ? rawJson
    : rawJson &&
      typeof rawJson === 'object' &&
      Array.isArray((rawJson as { sessions?: unknown }).sessions)
    ? (rawJson as { sessions: unknown[] }).sessions
    : [];

  const seen = new Set<string>();
  const normalized: WorshipSession[] = [];

  list.forEach((item, idx) => {
    const clean = normalizeWorshipSession(item as Partial<WorshipSession>, idx);
    if (clean && !seen.has(clean.slug)) {
      seen.add(clean.slug);
      normalized.push(clean);
    }
  });

  return normalized;
}

export function readPublicBackupFile(): WorshipBackupFile {
  const filePath = getPublicBackupFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      const sessions = parseBackupPayload(parsed);
      const updatedAt =
        parsed &&
        typeof parsed === 'object' &&
        typeof (parsed as { updatedAt?: unknown }).updatedAt === 'string'
          ? (parsed as { updatedAt: string }).updatedAt
          : new Date().toISOString();
      return {
        version: 1,
        updatedAt,
        sessions,
      };
    }
  } catch {
    // Gracefully fall back to empty backup
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    sessions: [],
  };
}

export function readPublicBackupSessions(): WorshipSession[] {
  return readPublicBackupFile().sessions;
}

export async function readRemoteBackupFile(options?: {
  bypassCache?: boolean;
}): Promise<WorshipBackupFile> {
  const targetUrl = getGithubLouvoresUrl();
  const bypassCache = Boolean(options?.bypassCache);
  const now = Date.now();

  if (
    !bypassCache &&
    remoteBackupCache &&
    remoteBackupCache.url === targetUrl &&
    now - remoteBackupCache.fetchedAt < GITHUB_CACHE_TTL_MS
  ) {
    return remoteBackupCache.backup;
  }

  if (!bypassCache && inflightRemoteBackupFetch) {
    return inflightRemoteBackupFetch;
  }

  const fetchPromise = (async (): Promise<WorshipBackupFile> => {
    try {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const requestUrl = `${targetUrl}${sep}cb=${Date.now()}`;

      const res = await fetch(requestUrl, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/plain;q=0.9',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        throw new Error(`GitHub raw HTTP ${res.status}`);
      }

      const rawText = (await res.text()).replace(/^\uFEFF/, '');
      const parsed = JSON.parse(rawText) as unknown;

      const isValidStructure =
        Array.isArray(parsed) ||
        Boolean(
          parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { sessions?: unknown }).sessions)
        );

      if (!isValidStructure) {
        throw new Error('Formato inválido no louvores.json do GitHub');
      }

      const sessions = parseBackupPayload(parsed);
      const updatedAt =
        parsed &&
        typeof parsed === 'object' &&
        typeof (parsed as { updatedAt?: unknown }).updatedAt === 'string'
          ? (parsed as { updatedAt: string }).updatedAt
          : new Date().toISOString();

      const backup: WorshipBackupFile = {
        version: 1,
        updatedAt,
        sessions,
      };

      remoteBackupCache = {
        url: targetUrl,
        fetchedAt: Date.now(),
        backup,
      };

      return backup;
    } catch (err) {
      console.warn('Falha ao ler louvores.json do GitHub, usando fallback:', err);
      if (remoteBackupCache && remoteBackupCache.url === targetUrl) {
        return remoteBackupCache.backup;
      }
      return readPublicBackupFile();
    } finally {
      inflightRemoteBackupFetch = null;
    }
  })();

  if (!bypassCache) {
    inflightRemoteBackupFetch = fetchPromise;
  }

  return fetchPromise;
}

export async function readRemoteBackupSessions(options?: {
  bypassCache?: boolean;
}): Promise<WorshipSession[]> {
  const backup = await readRemoteBackupFile(options);
  return backup.sessions;
}

export function writePublicBackupSessions(sessions: WorshipSession[]): {
  persistedToPublic: boolean;
  backup: WorshipBackupFile;
} {
  const normalized = parseBackupPayload(sessions);
  normalized.sort((a, b) => {
    const diff = getSessionSortTimestamp(b) - getSessionSortTimestamp(a);
    if (diff !== 0) return diff;
    return a.slug.localeCompare(b.slug);
  });

  const backup: WorshipBackupFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    sessions: normalized,
  };

  let persistedToPublic = false;
  try {
    const filePath = getPublicBackupFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(backup, null, 2), 'utf-8');
    persistedToPublic = true;
  } catch {
    // Read-only deployment (e.g. Netlify) — client exports louvores.json directly
  }

  return { persistedToPublic, backup };
}

function mergeStandalonePublicHtmlFiles(baseSessions: WorshipSession[]): WorshipSession[] {
  const entries: WorshipSession[] = [...baseSessions];
  const seenSlugs = new Set<string>(baseSessions.map((s) => s.slug));

  try {
    const publicDir = path.join(process.cwd(), 'public');
    const htmlFiles = collectPublicHtmlFiles(publicDir);

    for (const fullPath of htmlFiles) {
      const rel = path.relative(publicDir, fullPath).replace(/\\/g, '/');
      const baseName = path.basename(fullPath, '.html').toLowerCase();
      if (baseName.includes('criar')) continue;

      try {
        const stat = fs.statSync(fullPath);
        const raw = fs.readFileSync(fullPath, 'utf-8');
        const entry = parseStandaloneHtmlEntry(
          raw,
          baseName,
          `/${rel}`,
          stat.mtime.toISOString()
        );
        if (entry && !seenSlugs.has(entry.slug)) {
          seenSlugs.add(entry.slug);
          entries.push(entry);
        }
      } catch {
        // Ignore unreadable HTML
      }
    }
  } catch {
    // Gracefully continue if public directory cannot be inspected
  }

  entries.sort((a, b) => {
    const diff = getSessionSortTimestamp(b) - getSessionSortTimestamp(a);
    if (diff !== 0) return diff;
    return a.slug.localeCompare(b.slug);
  });

  return entries;
}

export function listPublicHtmlCatalog(): WorshipSession[] {
  const backupSessions = readPublicBackupSessions();
  return mergeStandalonePublicHtmlFiles(backupSessions);
}

export async function listRemotePublicHtmlCatalog(options?: {
  bypassCache?: boolean;
}): Promise<WorshipSession[]> {
  const backupSessions = await readRemoteBackupSessions(options);
  return mergeStandalonePublicHtmlFiles(backupSessions);
}

export function listCatalogEntries(): WorshipSession[] {
  const posts = listSavedPosts();
  const publicItems = listPublicHtmlCatalog();
  const seenSlugs = new Set(publicItems.map((p) => p.slug));
  const combined = [...publicItems];

  for (const post of posts) {
    if (!seenSlugs.has(post.slug)) {
      seenSlugs.add(post.slug);
      combined.push(post);
    }
  }

  combined.sort((a, b) => {
    const diff = getSessionSortTimestamp(b) - getSessionSortTimestamp(a);
    if (diff !== 0) return diff;
    return a.slug.localeCompare(b.slug);
  });

  return combined;
}

export async function listRemoteCatalogEntries(options?: {
  bypassCache?: boolean;
}): Promise<WorshipSession[]> {
  const posts = listSavedPosts();
  const publicItems = await listRemotePublicHtmlCatalog(options);
  const seenSlugs = new Set(publicItems.map((p) => p.slug));
  const combined = [...publicItems];

  for (const post of posts) {
    if (!seenSlugs.has(post.slug)) {
      seenSlugs.add(post.slug);
      combined.push(post);
    }
  }

  combined.sort((a, b) => {
    const diff = getSessionSortTimestamp(b) - getSessionSortTimestamp(a);
    if (diff !== 0) return diff;
    return a.slug.localeCompare(b.slug);
  });

  return combined;
}

export function getPostBySlug(slug: string): WorshipSession | null {
  if (!isValidSlug(slug)) return null;

  const backupMatch = readPublicBackupSessions().find((s) => s.slug === slug);
  if (backupMatch) {
    return { ...backupMatch, href: `/p/${backupMatch.slug}` };
  }

  if (slug === WORSHIP_SESSION.slug) {
    return { ...WORSHIP_SESSION, href: `/p/${WORSHIP_SESSION.slug}` };
  }

  for (const root of getReadableStorageRoots()) {
    const filePath = path.join(root, 'posts', `${slug}.json`);
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as WorshipSession;
      return { ...parsed, href: `/p/${parsed.slug}` };
    } catch {
      // Try next root
    }
  }
  return null;
}

export async function getRemotePostBySlug(
  slug: string
): Promise<WorshipSession | null> {
  if (!isValidSlug(slug)) return null;

  const remoteSessions = await readRemoteBackupSessions();
  const remoteMatch = remoteSessions.find((s) => s.slug === slug);
  if (remoteMatch) {
    return { ...remoteMatch, href: `/p/${remoteMatch.slug}` };
  }

  if (slug === WORSHIP_SESSION.slug) {
    return { ...WORSHIP_SESSION, href: `/p/${WORSHIP_SESSION.slug}` };
  }

  for (const root of getReadableStorageRoots()) {
    const filePath = path.join(root, 'posts', `${slug}.json`);
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as WorshipSession;
      return { ...parsed, href: `/p/${parsed.slug}` };
    } catch {
      // Try next root
    }
  }
  return null;
}

export function savePost(session: WorshipSession, htmlSnapshot?: string): WorshipSession {
  const root = resolveWritableStorageRoot();
  const filePath = path.join(root, 'posts', `${session.slug}.json`);
  fs.writeFileSync(filePath, JSON.stringify(session, null, 2), 'utf-8');

  if (htmlSnapshot) {
    const htmlPath = path.join(root, 'html', `${session.slug}.html`);
    fs.writeFileSync(htmlPath, htmlSnapshot, 'utf-8');
  }

  // Also sync into public/louvores.json when writable
  try {
    const current = readPublicBackupSessions();
    const filtered = current.filter((s) => s.slug !== session.slug);
    writePublicBackupSessions([{ ...session, href: `/p/${session.slug}` }, ...filtered]);
  } catch {
    // Ignore on read-only serverless deployments like Netlify
  }

  return session;
}

export function deletePostBySlug(slug: string): boolean {
  if (!isValidSlug(slug) || slug === WORSHIP_SESSION.slug) return false;
  let deleted = false;

  for (const root of getReadableStorageRoots()) {
    const filePath = path.join(root, 'posts', `${slug}.json`);
    try {
      if (!fs.existsSync(filePath)) continue;

      const htmlPath = path.join(root, 'html', `${slug}.html`);
      if (fs.existsSync(htmlPath)) {
        try {
          fs.unlinkSync(htmlPath);
        } catch {
          // Ignore cleanup error
        }
      }

      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as WorshipSession;
        const mediaUrls = [
          parsed.audioSrc,
          parsed.ministry?.imageUrl,
          parsed.styleCategory?.imageUrl,
          parsed.videoBroadcast?.thumbnailUrl,
        ];
        for (const url of mediaUrls) {
          if (url && url.startsWith('/api/media/')) {
            const fname = url.replace('/api/media/', '');
            if (isValidMediaFilename(fname)) {
              const mediaPath = path.join(root, 'uploads', fname);
              if (fs.existsSync(mediaPath)) {
                fs.unlinkSync(mediaPath);
              }
            }
          }
        }
      } catch {
        // Continue removing post JSON
      }

      fs.unlinkSync(filePath);
      deleted = true;
    } catch {
      // Ignore permission errors on read-only paths
    }
  }

  return deleted;
}
