/**
 * Single source of truth mapping legacy/DB product & project slugs to the
 * canonical indexed/sitemap URL slugs on https://www.craftolearn.in.
 *
 * Pure module (no Node or DOM imports) so server SSR, sitemap.xml, llms.txt,
 * product/project services, and detail pages resolve one consistent slug set.
 */

export type CatalogSlugKind = 'product' | 'project';

export interface CanonicalSlugEntry {
  kind: CatalogSlugKind;
  canonicalSlug: string;
  aliases: readonly string[];
}

export const CANONICAL_PRODUCT_SLUG_ENTRIES: readonly CanonicalSlugEntry[] = [
  {
    kind: 'product',
    canonicalSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
    aliases: [
      'smart-ultrasonic-parking-assistant',
      'smart-ultrasonic-parking-assistant-kit',
      'smart-ultrasonic-parking-kit',
    ],
  },
  {
    kind: 'product',
    canonicalSlug: 'smart-auto-plant-watering-system-kit',
    aliases: [
      'smart-auto-plant-watering-kit',
      'smart-auto-plant-watering',
    ],
  },
  {
    kind: 'product',
    canonicalSlug: 'arduino-uno-r3-microcontroller-board',
    aliases: [
      'arduino-uno-r3',
      'arduino-uno-r3-board',
    ],
  },
  {
    kind: 'product',
    canonicalSlug: 'arduino-mega-2560-prototyping-board',
    aliases: [
      'arduino-mega-2560',
      'arduino-mega-2560-r3',
    ],
  },
  {
    kind: 'product',
    canonicalSlug: 'esp32-nodemcu-development-board-2',
    aliases: [
      'esp32-devkit-v1',
      'esp32-nodemcu',
      'esp32-nodemcu-development-board',
    ],
  },
] as const;

export const CANONICAL_PROJECT_SLUG_ENTRIES: readonly CanonicalSlugEntry[] = [
  {
    kind: 'project',
    canonicalSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
    aliases: [
      'smart-ultrasonic-parking-assistant',
      'smart-ultrasonic-parking-assistant-kit',
      'smart-ultrasonic-parking-kit',
    ],
  },
  {
    kind: 'project',
    canonicalSlug: 'smart-auto-plant-watering-system-kit',
    aliases: [
      'smart-auto-plant-watering-kit',
      'smart-auto-plant-watering',
    ],
  },
] as const;

const buildLookupMap = (entries: readonly CanonicalSlugEntry[]): Map<string, CanonicalSlugEntry> => {
  const map = new Map<string, CanonicalSlugEntry>();
  for (const entry of entries) {
    map.set(entry.canonicalSlug.toLowerCase(), entry);
    for (const alias of entry.aliases) {
      map.set(alias.toLowerCase(), entry);
    }
  }
  return map;
};

const PRODUCT_SLUG_MAP = buildLookupMap(CANONICAL_PRODUCT_SLUG_ENTRIES);
const PROJECT_SLUG_MAP = buildLookupMap(CANONICAL_PROJECT_SLUG_ENTRIES);

const getMapForKind = (kind: CatalogSlugKind) =>
  kind === 'product' ? PRODUCT_SLUG_MAP : PROJECT_SLUG_MAP;

export function normalizeSlugValue(raw?: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
}

export function normalizeSlugKey(raw?: unknown): string {
  return normalizeSlugValue(raw).toLowerCase();
}

/**
 * Resolves any known alias or canonical slug to its authoritative indexed URL slug.
 * Unknown/new admin-created slugs pass through trimmed unchanged.
 */
export function resolveCanonicalSlug(kind: CatalogSlugKind, rawSlug?: unknown): string {
  const clean = normalizeSlugValue(rawSlug);
  if (!clean) return '';
  const hit = getMapForKind(kind).get(clean.toLowerCase());
  return hit ? hit.canonicalSlug : clean;
}

/**
 * Returns all candidate slugs (raw + canonical + aliases) to query in Supabase
 * so either DB slugs or indexed URL slugs locate the right row.
 */
export function getSlugLookupCandidates(kind: CatalogSlugKind, rawSlug?: unknown): string[] {
  const clean = normalizeSlugValue(rawSlug);
  if (!clean) return [];
  const hit = getMapForKind(kind).get(clean.toLowerCase());
  if (!hit) return [clean];
  return Array.from(new Set([clean, hit.canonicalSlug, ...hit.aliases]));
}

export function isKnownCanonicalOrAliasSlug(kind: CatalogSlugKind, rawSlug?: unknown): boolean {
  const key = normalizeSlugKey(rawSlug);
  if (!key) return false;
  return getMapForKind(kind).has(key);
}

/**
 * Collects all non-empty slug strings associated with a DB row for matching.
 */
export function getRowSlugCandidates(row: Record<string, any> | null | undefined): string[] {
  if (!row || typeof row !== 'object') return [];
  const d = row.data && typeof row.data === 'object' ? row.data : {};
  const list: unknown[] = [
    row.slug,
    d.slug,
    d.linkedProjectSlug,
    d.projectSlug,
    ...(Array.isArray(d.legacySlugs) ? d.legacySlugs : []),
    ...(Array.isArray(d.slugAliases) ? d.slugAliases : []),
  ];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const clean = normalizeSlugValue(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Returns true if a catalog row matches a requested slug/id directly or via alias mapping.
 */
export function doesRowMatchSlug(
  kind: CatalogSlugKind,
  row: Record<string, any> | null | undefined,
  requestedSlug: string
): boolean {
  if (!row || !requestedSlug) return false;
  const reqClean = normalizeSlugValue(requestedSlug);
  if (!reqClean) return false;
  if (String(row.id || '').trim() === reqClean) return true;

  const lookupKeys = new Set(getSlugLookupCandidates(kind, reqClean).map((s) => s.toLowerCase()));
  const rowCandidates = getRowSlugCandidates(row);
  for (const cand of rowCandidates) {
    const key = cand.toLowerCase();
    if (lookupKeys.has(key)) return true;
    const resolved = resolveCanonicalSlug(kind, cand).toLowerCase();
    if (lookupKeys.has(resolved)) return true;
  }
  return false;
}
