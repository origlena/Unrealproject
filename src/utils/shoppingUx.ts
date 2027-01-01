import type { Product } from '../types';
import { safeNumber, safeString, safeTimestampMs } from './catalog';
import { matchesFuzzyQuery } from './search';

export const RECENTLY_VIEWED_STORAGE_KEY = 'craftolearn_recently_viewed_v1';
export const COMPARE_PARTS_STORAGE_KEY = 'craftolearn_compare_parts_v1';
export const MAX_COMPARE_PARTS = 3;
export const MAX_RECENTLY_VIEWED = 8;

export type PriceRangeKey = 'all' | 'under-150' | '150-499' | '500-plus';
export type PartsSortKey = 'newest' | 'price-low' | 'price-high' | 'name-asc';

export interface PriceFilterOption {
  key: PriceRangeKey;
  label: string;
}

export const PRICE_FILTER_OPTIONS: readonly PriceFilterOption[] = [
  { key: 'all', label: 'All Prices' },
  { key: 'under-150', label: 'Under ₹150' },
  { key: '150-499', label: '₹150–₹499' },
  { key: '500-plus', label: '₹500+' },
] as const;

export const POPULAR_PART_SEARCH_TERMS: readonly string[] = [
  'Arduino',
  'ESP32',
  'Ultrasonic',
  'Servo',
  'OLED',
  'Breadboard',
] as const;

export interface RecentlyViewedEntry {
  slug: string;
  viewedAt: number;
}

export function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function matchesPriceRange(price: number, range: PriceRangeKey): boolean {
  const safe = Math.max(0, safeNumber(price, 0));
  if (range === 'all') return true;
  if (range === 'under-150') return safe < 150;
  if (range === '150-499') return safe >= 150 && safe <= 499;
  if (range === '500-plus') return safe >= 500;
  return true;
}

export function pushRecentlyViewed(
  existing: readonly RecentlyViewedEntry[],
  rawSlug: string,
  nowMs = Date.now(),
  max = MAX_RECENTLY_VIEWED
): RecentlyViewedEntry[] {
  const clean = safeString(rawSlug).trim();
  if (!clean) return [...existing];
  const filtered = existing.filter(
    (item) => item && safeString(item.slug).trim().toLowerCase() !== clean.toLowerCase()
  );
  return [{ slug: clean, viewedAt: nowMs }, ...filtered].slice(0, Math.max(1, max));
}

export function readRecentlyViewed(): RecentlyViewedEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => entry && typeof entry.slug === 'string' && entry.slug.trim())
      .map((entry) => ({
        slug: entry.slug.trim(),
        viewedAt: safeNumber(entry.viewedAt, 0),
      }))
      .slice(0, MAX_RECENTLY_VIEWED);
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(slug: string): RecentlyViewedEntry[] {
  const current = readRecentlyViewed();
  const next = pushRecentlyViewed(current, slug);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  return next;
}

export interface ToggleCompareResult {
  ids: string[];
  added: boolean;
  limitReached: boolean;
}

export function toggleComparePartId(
  currentIds: readonly string[],
  rawId: string,
  max = MAX_COMPARE_PARTS
): ToggleCompareResult {
  const clean = safeString(rawId).trim();
  const sanitized = sanitizeIdList(currentIds);
  if (!clean) {
    return { ids: sanitized, added: false, limitReached: false };
  }
  if (sanitized.includes(clean)) {
    return {
      ids: sanitized.filter((id) => id !== clean),
      added: false,
      limitReached: false,
    };
  }
  if (sanitized.length >= max) {
    return {
      ids: sanitized,
      added: false,
      limitReached: true,
    };
  }
  return {
    ids: [...sanitized, clean],
    added: true,
    limitReached: false,
  };
}

export interface PartSearchSuggestion {
  label: string;
  query: string;
  kind: 'part' | 'popular';
  slug?: string;
  price?: number;
}

export function getPartSearchSuggestions(
  parts: readonly Product[],
  rawQuery: string,
  limit = 6
): PartSearchSuggestion[] {
  const q = safeString(rawQuery).trim();
  if (!q) {
    return POPULAR_PART_SEARCH_TERMS.slice(0, limit).map((term) => ({
      label: term,
      query: term,
      kind: 'popular',
    }));
  }
  const safeParts = Array.isArray(parts) ? parts : [];
  const matches = safeParts
    .filter(
      (part) =>
        part &&
        typeof part === 'object' &&
        matchesFuzzyQuery(
          [
            part.name,
            part.shortDescription,
            part.categoryName,
            part.sku,
            ...(Array.isArray(part.tags) ? part.tags : []),
          ],
          q
        )
    )
    .slice(0, Math.max(1, limit))
    .map((part) => ({
      label: safeString(part.name, 'Part'),
      query: safeString(part.name),
      kind: 'part' as const,
      slug: safeString(part.slug || part.id),
      price: safeNumber(part.price, 0),
    }));

  return matches;
}

export interface FilterPartsOptions {
  searchQuery?: string;
  selectedCategory?: string;
  inStockOnly?: boolean;
  savedOnly?: boolean;
  savedIds?: ReadonlySet<string>;
  priceRange?: PriceRangeKey;
  sortBy?: PartsSortKey;
  extraPredicate?: (part: Product) => boolean;
}

export function filterAndSortParts(
  parts: readonly Product[],
  options: FilterPartsOptions
): Product[] {
  const q = safeString(options.searchQuery).trim().toLowerCase();
  const selCat = safeString(options.selectedCategory, 'all');
  const selCatLower = selCat.toLowerCase();
  const selCatPrefixLower = selCatLower.startsWith('name:') ? selCatLower.slice(5) : '';
  const priceRange: PriceRangeKey = options.priceRange || 'all';
  const sortBy: PartsSortKey = options.sortBy || 'newest';

  const filtered = (Array.isArray(parts) ? parts : []).filter((part) => {
    if (!part || typeof part !== 'object') return false;
    const catNameLower = safeString(part.categoryName).toLowerCase();
    const catId = safeString(part.categoryId);

    const matchesQuery =
      !q ||
      matchesFuzzyQuery(
        [
          part.name,
          part.shortDescription,
          part.categoryName,
          part.sku,
          ...(Array.isArray(part.tags) ? part.tags : []),
          ...(Array.isArray(part.specs) ? part.specs : []),
        ],
        q
      );

    const matchesCategory =
      selCat === 'all' ||
      catId === selCat ||
      (Boolean(selCatPrefixLower) && catNameLower === selCatPrefixLower) ||
      catNameLower === selCatLower;

    const matchesExtra = !options.extraPredicate || options.extraPredicate(part);
    const matchesStock = !options.inStockOnly || safeNumber(part.stock, 0) > 0;
    const matchesPrice = matchesPriceRange(safeNumber(part.price, 0), priceRange);
    const matchesSaved =
      !options.savedOnly || Boolean(options.savedIds && options.savedIds.has(part.id));

    return (
      matchesQuery &&
      matchesCategory &&
      matchesExtra &&
      matchesStock &&
      matchesPrice &&
      matchesSaved
    );
  });

  if (sortBy === 'price-low') {
    return [...filtered].sort((a, b) => {
      const diff = safeNumber(a.price, 0) - safeNumber(b.price, 0);
      return diff !== 0 ? diff : safeString(a.name).localeCompare(safeString(b.name));
    });
  }
  if (sortBy === 'price-high') {
    return [...filtered].sort((a, b) => {
      const diff = safeNumber(b.price, 0) - safeNumber(a.price, 0);
      return diff !== 0 ? diff : safeString(a.name).localeCompare(safeString(b.name));
    });
  }
  if (sortBy === 'name-asc') {
    return [...filtered].sort((a, b) =>
      safeString(a.name).localeCompare(safeString(b.name))
    );
  }
  return [...filtered].sort(
    (a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt)
  );
}
