import { NextResponse } from 'next/server';
import {
  getSessionSortTimestamp,
  listRemotePublicHtmlCatalog,
} from '@/lib/posts-store';
import { resolveSessionRhythm } from '@/lib/worship-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const entries = await listRemotePublicHtmlCatalog();

  // Sort strictly chronologically (oldest -> newest) so advancing moves forward in time
  const chronological = [...entries].sort((a, b) => {
    const diff = getSessionSortTimestamp(a) - getSessionSortTimestamp(b);
    if (diff !== 0) return diff;
    return a.slug.localeCompare(b.slug);
  });

  const items = chronological.map((entry) => {
    const rhythm = resolveSessionRhythm(entry);
    return {
      slug: entry.slug,
      href: entry.href || `/p/${entry.slug}`,
      title: entry.titleParts.join(' + '),
      singer: entry.ministry?.name || 'Ministração',
      imageUrl: entry.ministry?.imageUrl || '',
      recordedDate: entry.recordedDate || '',
      recordedIsoDate: entry.recordedIsoDate || '',
      sortTs: getSessionSortTimestamp(entry),
      rhythmStart: rhythm.start,
      rhythmEnd: rhythm.end,
    };
  });

  return NextResponse.json(
    { items },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
