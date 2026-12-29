import { Order, OrderItem } from '../types';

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
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}

export function isOrderItemPureSparePart(item: Partial<OrderItem> & Record<string, any>): boolean {
  if (!item || typeof item !== 'object') return false;
  const iType = String(item.itemType ?? item.item_type ?? '').trim().toLowerCase();
  if (iType === 'project') return false;
  const pType = String(item.productType ?? item.product_type ?? '').trim().toLowerCase();
  return pType === 'part' || iType === 'part';
}

export function getOrderItemDigitalLabSlug(
  item: (Partial<OrderItem> & Record<string, any>) | null | undefined
): string | null {
  if (!item || typeof item !== 'object') return null;
  const iType = String(item.itemType ?? item.item_type ?? '').trim().toLowerCase();
  const explicitProjectSlug =
    normalizeLabSlug(item.projectSlug ?? item.project_slug) ||
    normalizeLabSlug(item.linkedProjectSlug);

  if (explicitProjectSlug) {
    if (isOrderItemPureSparePart(item)) {
      return null;
    }
    return explicitProjectSlug;
  }

  if (iType === 'project') {
    return (
      normalizeLabSlug(item.slug ?? item.productSlug) ||
      normalizeLabSlug(item.projectId ?? item.project_id) ||
      normalizeLabSlug(item.productId ?? item.product_id)
    );
  }

  return null;
}

export function getOrderDigitalLabSlugs(
  order: (Partial<Order> & { items?: Array<Partial<OrderItem> & Record<string, any>> }) | null | undefined
): string[] {
  if (!order || !Array.isArray(order.items)) return [];
  const seen = new Set<string>();
  const slugs: string[] = [];

  for (const item of order.items) {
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
  order: (Partial<Order> & { items?: Array<Partial<OrderItem> & Record<string, any>> }) | null | undefined
): boolean {
  return getOrderDigitalLabSlugs(order).length > 0;
}
