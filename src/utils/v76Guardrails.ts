import type { Category, Coupon, Order, Product, Project } from '../types';

export const LEARN_FREE_PREVIEW_STEP_COUNT = 2;

export interface CouponRiskAssessment {
  requiresConfirmation: boolean;
  riskLevel: 'safe' | 'warning' | 'high';
  reasons: string[];
}

/**
 * Evaluates coupon codes before creation/activation to prevent accidental test/over-generous discounts.
 */
export function evaluateCouponRisk(input: {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minSpend?: number;
}): CouponRiskAssessment {
  const code = String(input.code || '').trim().toUpperCase();
  const value = Number(input.discountValue || 0);
  const minSpend = Number(input.minSpend || 0);
  const reasons: string[] = [];

  if (/\b(TEST|DEMO|FREE|TMP|TEMP|DEBUG|ADMIN)\b/.test(code) || /^(TEST|DEMO|FREE|TMP)/.test(code)) {
    reasons.push(`Code "${code}" matches a test/free/temporary naming pattern.`);
  }

  if (input.discountType === 'percentage' && value > 40) {
    reasons.push(`${value}% percentage discount exceeds the 40% safety threshold.`);
  }

  if (input.discountType === 'fixed') {
    if (value >= 400 && minSpend <= 0) {
      reasons.push(`Flat ₹${value} discount has no minimum order spend.`);
    } else if (minSpend > 0 && value / minSpend > 0.4) {
      reasons.push(
        `Flat ₹${value} discount on ₹${minSpend} min spend exceeds 40% effective discount.`
      );
    } else if (value >= 500) {
      reasons.push(`Large flat ₹${value} discount requires explicit confirmation.`);
    }
  }

  const riskLevel: CouponRiskAssessment['riskLevel'] =
    reasons.length >= 2 ||
    (input.discountType === 'percentage' && value >= 75) ||
    (input.discountType === 'fixed' && value >= 500 && minSpend <= 0)
      ? 'high'
      : reasons.length > 0
      ? 'warning'
      : 'safe';

  return {
    requiresConfirmation: reasons.length > 0,
    riskLevel,
    reasons,
  };
}

export interface CatalogDataWarning {
  id: string;
  severity: 'error' | 'warning';
  area: 'product' | 'project' | 'category';
  entityId: string;
  entityName: string;
  message: string;
}

const PART_KIT_ONLY_CLAIM_RE = /\b(5-step learn|step-by-step guide|detailed guide|code included|certificate included|all parts included|qr-verified stem certificate)\b/i;

/**
 * Read-only data-quality audit helper for Admin views (never mutates records).
 */
export function computeCatalogDataWarnings(input: {
  products: Product[];
  projects?: Project[];
  categories?: Category[];
}): CatalogDataWarning[] {
  const warnings: CatalogDataWarning[] = [];
  const products = Array.isArray(input.products) ? input.products : [];
  const projects = Array.isArray(input.projects) ? input.projects : [];
  const categories = Array.isArray(input.categories) ? input.categories : [];

  const projectById = new Map<string, Project>();
  const projectBySlug = new Map<string, Project>();
  for (const proj of projects) {
    if (proj.id) projectById.set(proj.id, proj);
    if (proj.slug) projectBySlug.set(proj.slug.toLowerCase(), proj);
  }

  for (const p of products) {
    const isKit =
      p.productType === 'kit' ||
      p.product_type === 'kit' ||
      Boolean(p.linkedProjectSlug && p.linkedProjectSlug.trim());
    const isPart = !isKit;

    // 1. Rating displayed without reviews
    const rawRating = Number((p as any).averageRating ?? (p as any).rating ?? 0);
    const rawReviewCount = Number((p as any).reviewCount ?? (p as any).ratingCount ?? 0);
    if (rawRating > 0 && rawReviewCount <= 0) {
      warnings.push({
        id: `rating-no-reviews-${p.id}`,
        severity: 'error',
        area: 'product',
        entityId: p.id,
        entityName: p.name,
        message: `Has rating (${rawRating}) with 0 verified reviews.`,
      });
    }

    // 2. Kit missing Learn guide link
    if (isKit && p.status === 'published') {
      const hasLinkedProj =
        (p.projectId && projectById.has(p.projectId)) ||
        (p.linkedProjectSlug && projectBySlug.has(p.linkedProjectSlug.toLowerCase())) ||
        projects.some((proj) => proj.productId === p.id);
      if (!hasLinkedProj) {
        warnings.push({
          id: `kit-no-guide-${p.id}`,
          severity: 'warning',
          area: 'product',
          entityId: p.id,
          entityName: p.name,
          message: 'Published Project Kit is not linked to a Learn guide.',
        });
      }
    }

    // 3. Spare part carrying kit-only guide/certificate copy
    if (isPart) {
      const textBlob = `${p.shortDescription || ''} ${p.description || ''}`;
      if (PART_KIT_ONLY_CLAIM_RE.test(textBlob)) {
        warnings.push({
          id: `part-kit-claim-${p.id}`,
          severity: 'warning',
          area: 'product',
          entityId: p.id,
          entityName: p.name,
          message: 'Spare part copy mentions kit-only claims (guide/code/certificate/all parts).',
        });
      }
    }

    // 4. Suspicious pricing (compareAt < price or draft ₹0/₹1 pricing)
    if (p.compareAtPrice && p.compareAtPrice > 0 && p.compareAtPrice < p.price) {
      warnings.push({
        id: `mrp-below-price-${p.id}`,
        severity: 'error',
        area: 'product',
        entityId: p.id,
        entityName: p.name,
        message: `MRP (₹${p.compareAtPrice}) is lower than selling price (₹${p.price}).`,
      });
    }
    if (p.price <= 5 && p.status === 'published') {
      warnings.push({
        id: `suspicious-price-${p.id}`,
        severity: 'error',
        area: 'product',
        entityId: p.id,
        entityName: p.name,
        message: `Published price (₹${p.price}) looks like a test/placeholder value.`,
      });
    }

    // 5. Plant kit controller mismatch watch (Plant/Soil kit copy vs Uno/ESP)
    if (
      isKit &&
      /plant|soil|watering/i.test(`${p.name} ${p.slug}`) &&
      /\b(esp32|esp8266|nodemcu)\b/i.test(`${p.name} ${p.shortDescription || ''} ${p.description || ''}`) &&
      /\b(arduino\s*uno|uno\s*r3)\b/i.test(`${p.name} ${p.shortDescription || ''} ${p.description || ''}`)
    ) {
      warnings.push({
        id: `plant-controller-mismatch-${p.id}`,
        severity: 'error',
        area: 'product',
        entityId: p.id,
        entityName: p.name,
        message:
          'Smart Plant kit mentions both Arduino Uno and ESP32/ESP8266 — verify actual board shipped before publishing.',
      });
    }
  }

  // 6. Self-linking BOM check on projects
  for (const proj of projects) {
    if (!proj.productId) continue;
    const contents = [...(proj.requiredComponents || []), ...(proj.kitContents || [])];
    const hasSelfRef = contents.some((item: any) => item?.componentId === proj.productId);
    if (hasSelfRef) {
      warnings.push({
        id: `bom-self-link-${proj.id}`,
        severity: 'error',
        area: 'project',
        entityId: proj.id,
        entityName: proj.title,
        message: 'Project BOM component links directly to its own parent kit product.',
      });
    }
  }

  // 7. Duplicate category names & empty published categories
  const seenNames = new Map<string, Category[]>();
  const productCountByCat = new Map<string, number>();
  for (const p of products) {
    if (p.status === 'published' && p.categoryId) {
      productCountByCat.set(p.categoryId, (productCountByCat.get(p.categoryId) || 0) + 1);
    }
  }

  for (const cat of categories) {
    const key = String(cat.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (key) {
      const list = seenNames.get(key) || [];
      list.push(cat);
      seenNames.set(key, list);
    }
    if (products.length > 0 && (productCountByCat.get(cat.id) || 0) === 0) {
      warnings.push({
        id: `empty-category-${cat.id}`,
        severity: 'warning',
        area: 'category',
        entityId: cat.id,
        entityName: cat.name,
        message: 'Category has 0 published products (hidden from homepage tiles & sitemap).',
      });
    }
  }

  for (const [, dupes] of seenNames.entries()) {
    if (dupes.length > 1) {
      warnings.push({
        id: `dup-category-${dupes[0].slug}`,
        severity: 'error',
        area: 'category',
        entityId: dupes[0].id,
        entityName: dupes[0].name,
        message: `Duplicate category name appears ${dupes.length} times (${dupes.map((d) => d.slug).join(', ')}).`,
      });
    }
  }

  return warnings;
}

/**
 * Pure helper enforcing V7.6 2-of-5 free Learn preview policy.
 * Non-buyers/logged-out users see strictly steps 1–2 unlocked and steps 3–5 locked.
 */
export function buildLearnPreviewState<T>(
  steps: T[],
  isUnlocked: boolean,
  freeStepCount: number = LEARN_FREE_PREVIEW_STEP_COUNT
): {
  isPreviewOnly: boolean;
  freeStepCount: number;
  visibleStepCount: number;
  lockedStepCount: number;
  isStepLocked: (stepIndex: number) => boolean;
} {
  const safeSteps = Array.isArray(steps) ? steps : [];
  const safeFree = Math.max(0, Math.min(safeSteps.length, Math.floor(freeStepCount)));
  if (isUnlocked) {
    return {
      isPreviewOnly: false,
      freeStepCount: safeSteps.length,
      visibleStepCount: safeSteps.length,
      lockedStepCount: 0,
      isStepLocked: () => false,
    };
  }
  return {
    isPreviewOnly: true,
    freeStepCount: safeFree,
    visibleStepCount: safeFree,
    lockedStepCount: Math.max(0, safeSteps.length - safeFree),
    isStepLocked: (stepIndex: number) => stepIndex >= safeFree,
  };
}

/**
 * Flags test/internal orders so KPI revenue/AOV can exclude them without deleting rows.
 */
export function isTestOrder(order: Partial<Order> & Record<string, any>): boolean {
  if (order?.isTestOrder === true || order?.is_test_order === true) return true;
  const noteBlob = `${order?.adminNotes || ''} ${order?.notes || ''} ${order?.customerNote || ''}`;
  if (/\[test\]|\b(test\s*order|demo\s*order|internal\s*test)\b/i.test(noteBlob)) return true;
  const email = String(order?.shippingAddress?.email || order?.userEmail || '').toLowerCase();
  if (email.endsWith('@test.local') || email.endsWith('@example.com')) return true;
  return false;
}

/**
 * Formats pending-dispatch age for paid orders awaiting shipment.
 */
export function getPendingDispatchAgeHours(
  order: Partial<Order>,
  nowMs: number = Date.now()
): number | null {
  const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
  const isAwaitingDispatch =
    order.orderStatus === 'confirmed' || order.orderStatus === 'processing' || order.orderStatus === 'pending';
  if (!isPaid || !isAwaitingDispatch || !order.createdAt) return null;
  const createdMs = new Date(order.createdAt).getTime();
  if (!Number.isFinite(createdMs) || createdMs > nowMs) return null;
  return Math.floor((nowMs - createdMs) / (1000 * 60 * 60));
}

/**
 * True only when real verified review count > 0 and average rating > 0.
 */
export function hasPublicVerifiedRating(stats: {
  averageRating?: number | null;
  totalReviews?: number | null;
}): boolean {
  const count = Number(stats?.totalReviews || 0);
  const avg = Number(stats?.averageRating || 0);
  return Number.isFinite(count) && count > 0 && Number.isFinite(avg) && avg > 0;
}

/**
 * Computes real aggregate review stats strictly from approved public.feedback rows.
 * Never trusts stale rating/reviewCount values stored on product JSONB documents.
 */
export function computeApprovedProductReviewStats(
  feedbackRows: ReadonlyArray<{
    is_approved?: boolean | null;
    isApproved?: boolean | null;
    rating?: number | null;
    data?: Record<string, any> | null;
    productId?: string | null;
    projectSlug?: string | null;
    projectName?: string | null;
  }>,
  target: {
    id?: string | null;
    slug?: string | null;
    name?: string | null;
    projectId?: string | null;
  }
): { averageRating: number; reviewCount: number } | undefined {
  if (!Array.isArray(feedbackRows) || feedbackRows.length === 0) return undefined;
  const targetId = String(target?.id || '').trim().toLowerCase();
  const targetSlug = String(target?.slug || '').trim().toLowerCase();
  const targetName = String(target?.name || '').trim().toLowerCase();
  const targetProjectId = String(target?.projectId || '').trim().toLowerCase();

  let sum = 0;
  let count = 0;

  for (const row of feedbackRows) {
    if (!row) continue;
    const d = (row.data && typeof row.data === 'object' ? row.data : {}) as Record<string, any>;
    const approved =
      row.is_approved === false || row.isApproved === false || d.isApproved === false
        ? false
        : row.is_approved === true || row.isApproved === true || d.isApproved === true;
    if (!approved) continue;

    const rawRating = Number(row.rating ?? d.rating ?? 0);
    if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) continue;

    const rProdId = String(row.productId ?? d.productId ?? '').trim().toLowerCase();
    const rProjId = String(d.projectId ?? '').trim().toLowerCase();
    const rSlug = String(row.projectSlug ?? d.projectSlug ?? d.productSlug ?? '').trim().toLowerCase();
    const rName = String(row.projectName ?? d.projectName ?? d.productName ?? '').trim().toLowerCase();

    const matched =
      (targetId && (rProdId === targetId || rProjId === targetId)) ||
      (targetProjectId && rProjId === targetProjectId) ||
      (targetSlug && rSlug === targetSlug) ||
      (targetName && rName === targetName);

    if (!matched) continue;
    sum += rawRating;
    count += 1;
  }

  if (count === 0) return undefined;
  return {
    reviewCount: count,
    averageRating: Number((sum / count).toFixed(1)),
  };
}

export function isCouponExpired(coupon: Partial<Coupon>, nowMs: number = Date.now()): boolean {
  if (!coupon.expiryDate) return false;
  const t = new Date(coupon.expiryDate).getTime();
  return Number.isFinite(t) && t < nowMs;
}
