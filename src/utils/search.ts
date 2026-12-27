import type { KitCatalogEntry } from './catalog';

export function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactAlnum(value: string): string {
  return normalizeSearchText(value).replace(/\s+/g, '');
}

export function levenshteinDistance(a: string, b: string, maxLimit = 3): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxLimit) return maxLimit + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxLimit) return maxLimit + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (!needle || needle.length < 3) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) ni++;
  }
  return ni === needle.length;
}

/**
 * Returns a positive match score (0 = no match, higher = better match).
 * Supports exact substrings, collapsed spacing ("esp 32" <-> "esp32"),
 * and typo tolerance ("arduno", "sensr", "ultrasonc").
 */
export function fuzzyFieldScore(fields: Array<unknown>, rawQuery: string): number {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return 1;

  const queryTokens = normQuery.split(' ').filter(Boolean);
  const compactQuery = compactAlnum(normQuery);

  const normalizedFields = fields
    .map((f) => normalizeSearchText(f))
    .filter(Boolean);

  if (normalizedFields.length === 0) return 0;

  const joined = normalizedFields.join(' ');
  const compactJoined = compactAlnum(joined);
  const words = joined.split(' ').filter(Boolean);

  // Exact full phrase match in primary field
  if (normalizedFields[0].includes(normQuery)) return 100;
  if (joined.includes(normQuery)) return 85;
  if (compactQuery.length >= 3 && compactJoined.includes(compactQuery)) return 80;

  // Token-by-token evaluation (every query token must match either directly or fuzzily)
  let totalTokenScore = 0;
  for (const token of queryTokens) {
    if (token.length === 0) continue;

    if (words.some((w) => w.startsWith(token))) {
      totalTokenScore += 30;
      continue;
    }

    if (joined.includes(token)) {
      totalTokenScore += 24;
      continue;
    }

    if (token.length >= 3) {
      const allowedDist = token.length >= 6 ? 2 : 1;
      let bestDist = allowedDist + 1;

      for (const word of words) {
        if (Math.abs(word.length - token.length) > allowedDist) continue;
        const d = levenshteinDistance(token, word, allowedDist);
        if (d < bestDist) bestDist = d;
        if (bestDist === 0) break;
      }

      // Also check prefixes of longer words for partial typo matches (e.g. "ultrasonc" vs "ultrasonic")
      if (bestDist > allowedDist) {
        for (const word of words) {
          if (word.length > token.length + 1) {
            const slice = word.slice(0, token.length + 1);
            const d = levenshteinDistance(token, slice, allowedDist);
            if (d < bestDist) bestDist = d;
          }
        }
      }

      if (bestDist <= allowedDist) {
        totalTokenScore += bestDist === 1 ? 18 : 12;
        continue;
      }

      if (
        token.length >= 4 &&
        words.some((w) => w.length >= token.length && Math.abs(w.length - token.length) <= 2 && isOrderedSubsequence(token, w))
      ) {
        totalTokenScore += 10;
        continue;
      }
    }

    return 0;
  }

  return totalTokenScore;
}

export function matchesFuzzyQuery(fields: Array<unknown>, rawQuery: string): boolean {
  return fuzzyFieldScore(fields, rawQuery) > 0;
}

export type KitPickerLevel = 'beginner' | 'intermediate' | 'advanced';
export type KitPickerBudget = 'under-1000' | '1000-2000' | 'any';
export type KitPickerGoal = 'science-fair' | 'robotics' | 'smart-iot';

export interface KitPickerCriteria {
  level: KitPickerLevel;
  budget: KitPickerBudget;
  goal: KitPickerGoal;
}

export function recommendKits(
  kits: KitCatalogEntry[],
  criteria: KitPickerCriteria,
  limit = 2
): KitCatalogEntry[] {
  const valid = (Array.isArray(kits) ? kits : []).filter(
    (k) => k && typeof k === 'object' && (!k.rawProduct || (k.rawProduct.stock ?? 0) > 0)
  );
  const pool = valid.length > 0 ? valid : Array.isArray(kits) ? kits : [];

  const goalKeywords: Record<KitPickerGoal, string[]> = {
    'science-fair': ['school', 'science', 'solar', 'alarm', 'automatic', 'water', 'exhibition', 'starter', 'beginner'],
    robotics: ['robot', 'car', 'rover', 'obstacle', 'line', 'motor', 'servo', 'ultrasonic', 'bot'],
    'smart-iot': ['iot', 'esp32', 'esp8266', 'wifi', 'smart', 'blynk', 'cloud', 'automation', 'home'],
  };

  const levelKeywords: Record<KitPickerLevel, string[]> = {
    beginner: ['beginner', 'school', 'starter', 'basic', 'uno', 'breadboard'],
    intermediate: ['intermediate', 'arduino', 'sensor', 'automation', 'robotics'],
    advanced: ['advanced', 'esp32', 'iot', 'wifi', 'telemetry', 'cloud'],
  };

  const scored = pool.map((kit) => {
    let score = 0;
    const haystack = normalizeSearchText(
      [kit.title, kit.category, kit.difficulty, kit.shortDescription, kit.description, ...(kit.tags || [])].join(' ')
    );

    const diff = normalizeSearchText(kit.difficulty);
    if (diff === criteria.level) {
      score += 40;
    } else if (levelKeywords[criteria.level].some((kw) => haystack.includes(kw))) {
      score += 24;
    }

    const price = typeof kit.price === 'number' && Number.isFinite(kit.price) ? kit.price : null;
    if (price !== null) {
      if (criteria.budget === 'under-1000') {
        score += price <= 1000 ? 35 : Math.max(-20, 15 - Math.floor((price - 1000) / 200));
      } else if (criteria.budget === '1000-2000') {
        score += price >= 950 && price <= 2050 ? 35 : 8;
      } else {
        score += 20;
      }
    }

    for (const kw of goalKeywords[criteria.goal]) {
      if (haystack.includes(kw)) score += 16;
    }

    if (kit.featured) score += 8;
    if (kit.hasLabGuide) score += 6;
    if (kit.rawProduct) score += 5;

    return { kit, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.kit);
}
