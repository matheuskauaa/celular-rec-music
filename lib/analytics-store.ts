import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSupabaseAdminClient } from './supabase-admin';

export interface WorshipViewStat {
  slug: string;
  viewCount: number;
  lastViewedAt: string;
}

interface AnalyticsStoreFile {
  views: Record<string, WorshipViewStat>;
}

const LOCAL_DATA_FILE = path.join(process.cwd(), 'data', 'worship-analytics.json');
const TMP_DATA_FILE = path.join(os.tmpdir(), 'rec-music-analytics.json');

function readLocalAnalyticsFile(): AnalyticsStoreFile {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<AnalyticsStoreFile>;
        if (parsed && parsed.views && typeof parsed.views === 'object') {
          return { views: parsed.views };
        }
      }
    } catch {
      // Try next file location
    }
  }
  return { views: {} };
}

function writeLocalAnalyticsFile(data: AnalyticsStoreFile): void {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      return;
    } catch {
      // Fallback to /tmp if project directory is read-only
    }
  }
}

export async function recordWorshipView(slug: string): Promise<number> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug || !/^[a-z0-9-]+$/.test(cleanSlug)) return 0;

  const nowIso = new Date().toISOString();
  const store = readLocalAnalyticsFile();
  const existing = store.views[cleanSlug];
  const nextLocalCount = (existing?.viewCount || 0) + 1;
  store.views[cleanSlug] = {
    slug: cleanSlug,
    viewCount: nextLocalCount,
    lastViewedAt: nowIso,
  };
  writeLocalAnalyticsFile(store);

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data: currentRow } = await supabase
        .from('worship_views')
        .select('view_count')
        .eq('slug', cleanSlug)
        .maybeSingle();

      const nextCloudCount = Math.max(
        nextLocalCount,
        Number(currentRow?.view_count || 0) + 1
      );

      await supabase.from('worship_views').upsert(
        {
          slug: cleanSlug,
          view_count: nextCloudCount,
          updated_at: nowIso,
        },
        { onConflict: 'slug' }
      );
      return nextCloudCount;
    } catch {
      // Keep local count if Supabase table isn't created yet
    }
  }

  return nextLocalCount;
}

export async function getAllWorshipViewStats(): Promise<
  Record<string, WorshipViewStat>
> {
  const local = readLocalAnalyticsFile().views;
  const merged: Record<string, WorshipViewStat> = { ...local };

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data } = await supabase
        .from('worship_views')
        .select('slug, view_count, updated_at');

      if (Array.isArray(data)) {
        for (const row of data) {
          const slug = String(row.slug || '');
          if (!slug) continue;
          const cloudCount = Number(row.view_count || 0);
          const localCount = merged[slug]?.viewCount || 0;
          merged[slug] = {
            slug,
            viewCount: Math.max(cloudCount, localCount),
            lastViewedAt: String(
              row.updated_at || merged[slug]?.lastViewedAt || ''
            ),
          };
        }
      }
    } catch {
      // Graceful fallback to local views
    }
  }

  return merged;
}
