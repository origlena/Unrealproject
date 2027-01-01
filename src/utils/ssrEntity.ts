import { CatalogSlugKind, doesRowMatchSlug, normalizeSlugValue, resolveCanonicalSlug } from '../config/slugAliases';

export const SSR_ENTITY_SCRIPT_ID = 'cl-ssr-entity';

export interface SsrEntityPayload<T = Record<string, unknown>> {
  kind: CatalogSlugKind;
  requestedSlug?: string;
  canonicalSlug?: string;
  entity: T;
}

export function safeDecodeSlug(raw?: string | null): string {
  const input = String(raw ?? '').trim();
  if (!input) return '';
  try {
    return decodeURIComponent(input).trim();
  } catch {
    return input;
  }
}

/**
 * Pure parser/validator for the embedded SSR entity JSON payload.
 * Returns the entity only if `kind` matches and `slug` resolves to the same
 * canonical product/project via the shared slug alias map.
 */
export function parseSsrEntityPayload<T extends Record<string, any>>(
  rawJson: string | null | undefined,
  kind: CatalogSlugKind,
  slug: string | null | undefined
): T | null {
  if (!rawJson) return null;
  const decodedSlug = safeDecodeSlug(slug);
  if (!decodedSlug) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const payload = parsed as Partial<SsrEntityPayload<T>>;
  if (payload.kind !== kind) return null;
  if (!payload.entity || typeof payload.entity !== 'object') return null;

  const targetCanonical = resolveCanonicalSlug(kind, decodedSlug).toLowerCase();
  const payloadCanonical = resolveCanonicalSlug(kind, payload.canonicalSlug || '').toLowerCase();
  const payloadRequested = resolveCanonicalSlug(kind, payload.requestedSlug || '').toLowerCase();

  const matchesSlug =
    (Boolean(payloadCanonical) && payloadCanonical === targetCanonical) ||
    (Boolean(payloadRequested) && payloadRequested === targetCanonical) ||
    doesRowMatchSlug(kind, payload.entity, decodedSlug);

  if (!matchesSlug) return null;

  const entity = payload.entity as T;
  const normalizedEntitySlug = normalizeSlugValue(entity.slug);
  if (!normalizedEntitySlug && payload.canonicalSlug) {
    return { ...entity, slug: normalizeSlugValue(payload.canonicalSlug) };
  }
  return entity;
}

/**
 * Browser-safe reader for `<script id="cl-ssr-entity" type="application/json">`.
 * Used during initial hydration of ProductDetailPage / ProjectDetailPage so React
 * never flashes a skeleton or replaces valid SSR HTML with "Product not found".
 */
export function readSsrEntity<T extends Record<string, any>>(
  kind: CatalogSlugKind,
  slug: string | null | undefined
): T | null {
  if (typeof document === 'undefined') return null;
  try {
    const el = document.getElementById(SSR_ENTITY_SCRIPT_ID);
    if (!el || !el.textContent) return null;
    return parseSsrEntityPayload<T>(el.textContent, kind, slug);
  } catch {
    return null;
  }
}
