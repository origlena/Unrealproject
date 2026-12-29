const INVALID_SLUGS = new Set([
  '',
  'null',
  'undefined',
  'none',
  'n/a',
  'na',
  'false',
  'true',
  '-',
]);

export function normalizeLabSlug(raw?: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (INVALID_SLUGS.has(trimmed.toLowerCase())) return null;
  // Reject obvious whitespace or invalid path chars
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}

export function isOrderItemPureSparePart(item: Record<string, any> | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  const iType = String(item.item_type ?? item.itemType ?? '').trim().toLowerCase();
  if (iType === 'project') return false;
  const pType = String(item.product_type ?? item.productType ?? '').trim().toLowerCase();
  if (pType === 'part' || iType === 'part') return true;
  return false;
}

export function getOrderItemDigitalLabSlug(item: Record<string, any> | null | undefined): string | null {
  if (!item || typeof item !== 'object') return null;
  const iType = String(item.item_type ?? item.itemType ?? '').trim().toLowerCase();
  const explicitProjectSlug =
    normalizeLabSlug(item.project_slug) ||
    normalizeLabSlug(item.linkedProjectSlug) ||
    normalizeLabSlug(item.projectSlug);

  // Only allow an item to unlock a Learn Guide / Digital Lab if it has a real explicit project_slug / linkedProjectSlug / projectSlug
  // OR is explicitly an item_type === 'project' kit item.
  // Pure spare parts (product_type === 'part' or item_type === 'part') NEVER unlock a guide.
  if (explicitProjectSlug) {
    if (isOrderItemPureSparePart(item)) {
      return null;
    }
    return explicitProjectSlug;
  }

  if (iType === 'project') {
    return (
      normalizeLabSlug(item.slug) ||
      normalizeLabSlug(item.productSlug) ||
      normalizeLabSlug(item.projectId ?? item.project_id) ||
      normalizeLabSlug(item.productId ?? item.product_id)
    );
  }

  return null;
}

export function getOrderDigitalLabSlugs(
  order: { items?: any[]; data?: { items?: any[] } } | Record<string, any> | null | undefined
): string[] {
  if (!order) return [];
  const rawItems = Array.isArray(order.items)
    ? order.items
    : Array.isArray(order.data?.items)
    ? order.data.items
    : [];
  if (rawItems.length === 0) return [];

  const seen = new Set<string>();
  const slugs: string[] = [];

  for (const item of rawItems) {
    const slug = getOrderItemDigitalLabSlug(item);
    if (!slug) continue;
    const key = slug.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    slugs.push(slug);
  }

  return slugs;
}

export function orderHasDigitalLab(
  order: { items?: any[]; data?: { items?: any[] } } | Record<string, any> | null | undefined
): boolean {
  return getOrderDigitalLabSlugs(order).length > 0;
}

export function attachOrderLabMeta<T extends Record<string, any>>(
  order: T
): T & {
  hasDigitalLab: boolean;
  hasLearnGuide: boolean;
  unlockedLabSlugs: string[];
  unlockedSlugs: string[];
} {
  const unlockedLabSlugs = getOrderDigitalLabSlugs(order);
  const unlocked = unlockedLabSlugs.length > 0;
  return {
    ...order,
    hasDigitalLab: unlocked,
    hasLearnGuide: unlocked,
    unlockedLabSlugs,
    unlockedSlugs: unlockedLabSlugs,
  };
}
