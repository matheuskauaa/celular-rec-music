import { WorshipRhythmLevel } from './worship-data';

export interface CatalogNavItem {
  slug: string;
  href: string;
  title: string;
  singer: string;
  imageUrl?: string;
  recordedDate: string;
  recordedIsoDate: string;
  sortTs: number;
  rhythmStart?: WorshipRhythmLevel;
  rhythmEnd?: WorshipRhythmLevel;
}

export interface ShuffleQueueState {
  order: string[];
  cursor: number;
  signature: string;
  customized?: boolean;
}

export const SHUFFLE_QUEUE_STORAGE_KEY = 'rec-music-shuffle-queue-v1';
export const SHUFFLE_QUEUE_CHANGE_EVENT = 'rec-music-shuffle-queue-change';

export function buildCatalogSignature(items: CatalogNavItem[]): string {
  return items
    .map((i) => i.slug)
    .sort()
    .join('|');
}

function fisherYatesShuffle(arr: string[]): string[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

type RhythmBucketKey = `${WorshipRhythmLevel}->${WorshipRhythmLevel}`;

function getBucketKey(item?: CatalogNavItem): RhythmBucketKey {
  const start: WorshipRhythmLevel = item?.rhythmStart || 'medio';
  const end: WorshipRhythmLevel = item?.rhythmEnd || start;
  return `${start}->${end}`;
}

function getProgressionSequence(startKey: RhythmBucketKey): RhythmBucketKey[] {
  switch (startKey) {
    // Começa calmo e sobe progressivamente passando pelas transições até agitado
    case 'calmo->calmo':
      return [
        'calmo->calmo',
        'calmo->medio',
        'medio->calmo',
        'medio->medio',
        'medio->agitado',
        'agitado->medio',
        'agitado->agitado',
        'calmo->agitado',
        'agitado->calmo',
      ];
    case 'calmo->medio':
      return [
        'calmo->medio',
        'medio->medio',
        'medio->agitado',
        'agitado->medio',
        'agitado->agitado',
        'medio->calmo',
        'calmo->calmo',
        'calmo->agitado',
        'agitado->calmo',
      ];
    case 'calmo->agitado':
      return [
        'calmo->agitado',
        'agitado->agitado',
        'agitado->medio',
        'medio->agitado',
        'medio->medio',
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'agitado->calmo',
      ];

    // Começa agitado: agitada -> média-agitada -> média -> média-calma -> calma
    case 'agitado->agitado':
      return [
        'agitado->agitado',
        'agitado->medio',
        'medio->agitado',
        'medio->medio',
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'agitado->calmo',
        'calmo->agitado',
      ];
    case 'agitado->medio':
      return [
        'agitado->medio',
        'medio->agitado',
        'medio->medio',
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'agitado->calmo',
        'calmo->agitado',
        'agitado->agitado',
      ];
    case 'agitado->calmo':
      return [
        'agitado->calmo',
        'calmo->calmo',
        'calmo->medio',
        'medio->calmo',
        'medio->medio',
        'medio->agitado',
        'agitado->medio',
        'agitado->agitado',
        'calmo->agitado',
      ];

    // Começa médio: segue até agitada, depois média-calma e depois calma
    case 'medio->calmo':
      return [
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'medio->medio',
        'medio->agitado',
        'agitado->agitado',
        'agitado->medio',
        'calmo->agitado',
        'agitado->calmo',
      ];
    case 'medio->agitado':
      return [
        'medio->agitado',
        'agitado->agitado',
        'agitado->medio',
        'medio->medio',
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'agitado->calmo',
        'calmo->agitado',
      ];
    case 'medio->medio':
    default:
      return [
        'medio->medio',
        'medio->agitado',
        'agitado->agitado',
        'agitado->medio',
        'medio->calmo',
        'calmo->medio',
        'calmo->calmo',
        'agitado->calmo',
        'calmo->agitado',
      ];
  }
}

export function generateShuffledOrder(
  items: CatalogNavItem[],
  startSlug?: string
): string[] {
  const uniqueItems: CatalogNavItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.slug || seen.has(item.slug)) continue;
    seen.add(item.slug);
    uniqueItems.push(item);
  }
  if (uniqueItems.length === 0) return [];

  const buckets = new Map<RhythmBucketKey, string[]>();
  const itemBySlug = new Map<string, CatalogNavItem>();

  for (const item of uniqueItems) {
    itemBySlug.set(item.slug, item);
    if (startSlug && item.slug === startSlug) continue;
    const key = getBucketKey(item);
    const list = buckets.get(key);
    if (list) list.push(item.slug);
    else buckets.set(key, [item.slug]);
  }

  const startItem = startSlug ? itemBySlug.get(startSlug) : undefined;
  const startKey = getBucketKey(startItem);
  const sequence = getProgressionSequence(startKey);

  const ordered: string[] = [];
  if (startItem) {
    ordered.push(startItem.slug);
  }

  for (const bucketKey of sequence) {
    const slugs = buckets.get(bucketKey);
    if (slugs && slugs.length > 0) {
      ordered.push(...fisherYatesShuffle(slugs));
    }
  }

  return ordered;
}

export function readStoredShuffleQueue(): ShuffleQueueState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SHUFFLE_QUEUE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShuffleQueueState;
    if (
      parsed &&
      Array.isArray(parsed.order) &&
      typeof parsed.cursor === 'number' &&
      typeof parsed.signature === 'string'
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed queue
  }
  return null;
}

export function writeStoredShuffleQueue(queue: ShuffleQueueState): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SHUFFLE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    window.dispatchEvent(new Event(SHUFFLE_QUEUE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Ensures an active playback queue exists for the current catalog
 * and includes `currentSlug`. Preserves customized queues (reordered/filtered/edited)
 * as long as `currentSlug` is part of them.
 */
export function ensureShuffleQueueForCurrent(
  items: CatalogNavItem[],
  currentSlug: string
): ShuffleQueueState {
  const sig = buildCatalogSignature(items);
  if (items.length === 0) {
    return { order: currentSlug ? [currentSlug] : [], cursor: 0, signature: sig };
  }

  const existing = readStoredShuffleQueue();
  const validSlugsSet = new Set(items.map((i) => i.slug));
  if (existing && existing.order.length > 0) {
    const validOrder = existing.order.filter((s) => validSlugsSet.has(s));
    const isCustomizedAndValid =
      Boolean(existing.customized) && validOrder.includes(currentSlug);
    const matchesCatalogSig =
      existing.signature === sig && validOrder.includes(currentSlug);

    if (isCustomizedAndValid || matchesCatalogSig) {
      const idx = validOrder.indexOf(currentSlug);
      if (
        existing.cursor !== idx ||
        validOrder.length !== existing.order.length ||
        existing.signature !== sig
      ) {
        const updated: ShuffleQueueState = {
          order: validOrder,
          cursor: Math.max(0, idx),
          signature: sig,
          customized: existing.customized,
        };
        writeStoredShuffleQueue(updated);
        return updated;
      }
      return existing;
    }
  }

  const order = generateShuffledOrder(items, currentSlug);
  const created: ShuffleQueueState = {
    order,
    cursor: Math.max(0, order.indexOf(currentSlug)),
    signature: sig,
    customized: false,
  };
  writeStoredShuffleQueue(created);
  return created;
}

export function createFreshShuffleQueue(
  items: CatalogNavItem[],
  currentSlug: string
): ShuffleQueueState {
  const sig = buildCatalogSignature(items);
  const order = generateShuffledOrder(items, currentSlug);
  const created: ShuffleQueueState = {
    order,
    cursor: Math.max(0, order.indexOf(currentSlug)),
    signature: sig,
    customized: false,
  };
  writeStoredShuffleQueue(created);
  return created;
}

export function setCustomQueueOrder(
  orderedSlugs: string[],
  items: CatalogNavItem[],
  startSlug?: string
): ShuffleQueueState {
  const uniqueOrder = Array.from(new Set(orderedSlugs.filter(Boolean)));
  const sig = buildCatalogSignature(items);
  const targetSlug = startSlug || uniqueOrder[0] || '';
  const created: ShuffleQueueState = {
    order: uniqueOrder,
    cursor: Math.max(0, uniqueOrder.indexOf(targetSlug)),
    signature: sig,
    customized: true,
  };
  writeStoredShuffleQueue(created);
  return created;
}

export function moveQueueItem(
  queue: ShuffleQueueState | null,
  items: CatalogNavItem[],
  slugToMove: string,
  direction: -1 | 1,
  currentSlug: string
): ShuffleQueueState | null {
  const baseOrder =
    queue && queue.order.length > 0
      ? [...queue.order]
      : items.map((i) => i.slug);
  const idx = baseOrder.indexOf(slugToMove);
  if (idx < 0) return null;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= baseOrder.length) return null;

  const swapped = [...baseOrder];
  const tmp = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = tmp;

  const sig = buildCatalogSignature(items);
  const updated: ShuffleQueueState = {
    order: swapped,
    cursor: Math.max(0, swapped.indexOf(currentSlug)),
    signature: sig,
    customized: true,
  };
  writeStoredShuffleQueue(updated);
  return updated;
}

export function setQueueOrderPreserveCurrent(
  orderedSlugs: string[],
  items: CatalogNavItem[],
  currentSlug: string
): ShuffleQueueState {
  const uniqueOrder = Array.from(new Set(orderedSlugs.filter(Boolean)));
  const sig = buildCatalogSignature(items);
  const idx = uniqueOrder.indexOf(currentSlug);
  const updated: ShuffleQueueState = {
    order: uniqueOrder,
    cursor: Math.max(0, idx),
    signature: sig,
    customized: true,
  };
  writeStoredShuffleQueue(updated);
  return updated;
}

export function insertNextInQueue(
  queue: ShuffleQueueState | null,
  items: CatalogNavItem[],
  nextSlug: string,
  currentSlug: string
): ShuffleQueueState {
  const baseOrder =
    queue && queue.order.length > 0
      ? [...queue.order]
      : items.map((i) => i.slug);

  const withoutNext = baseOrder.filter((s) => s !== nextSlug);
  const curIdx = currentSlug ? withoutNext.indexOf(currentSlug) : -1;
  const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
  withoutNext.splice(insertAt, 0, nextSlug);

  const sig = buildCatalogSignature(items);
  const updated: ShuffleQueueState = {
    order: withoutNext,
    cursor: Math.max(0, withoutNext.indexOf(currentSlug)),
    signature: sig,
    customized: true,
  };
  writeStoredShuffleQueue(updated);
  return updated;
}

export function removeQueueItem(
  queue: ShuffleQueueState | null,
  items: CatalogNavItem[],
  slugToRemove: string,
  currentSlug: string
): ShuffleQueueState | null {
  const baseOrder =
    queue && queue.order.length > 0
      ? [...queue.order]
      : items.map((i) => i.slug);
  if (baseOrder.length <= 1) return null;
  const filtered = baseOrder.filter((s) => s !== slugToRemove);
  if (filtered.length === baseOrder.length) return null;

  const sig = buildCatalogSignature(items);
  const updated: ShuffleQueueState = {
    order: filtered,
    cursor: Math.max(0, filtered.indexOf(currentSlug)),
    signature: sig,
    customized: true,
  };
  writeStoredShuffleQueue(updated);
  return updated;
}

export function getQueueStepTarget(
  queue: ShuffleQueueState | null,
  items: CatalogNavItem[],
  direction: -1 | 1,
  currentSlug: string
): { target: CatalogNavItem | null; nextCursor: number; wrappedToStart: boolean } {
  if (items.length === 0) {
    return { target: null, nextCursor: 0, wrappedToStart: false };
  }
  const itemMap = new Map(items.map((i) => [i.slug, i]));
  const rawOrder =
    queue && queue.order.length > 0 ? queue.order : items.map((i) => i.slug);
  const order = rawOrder.filter((s) => itemMap.has(s));
  const safeOrder = order.length > 0 ? order : items.map((i) => i.slug);
  const curIdx = Math.max(0, safeOrder.indexOf(currentSlug));
  const rawNext = curIdx + direction;
  const wrappedToStart = direction > 0 && rawNext >= safeOrder.length;
  const nextIdx = (rawNext + safeOrder.length) % safeOrder.length;
  const nextSlug = safeOrder[nextIdx];
  return {
    target: itemMap.get(nextSlug) || items[0] || null,
    nextCursor: nextIdx,
    wrappedToStart,
  };
}
