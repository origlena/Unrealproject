import { syncProductKitToProject } from './catalogSync.js';
import { isOrderItemPureSparePart, normalizeLabSlug } from './orderLab.js';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export const PAID_ORDER_STATUSES = new Set([
  'paid',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
]);

export const PAID_PAYMENT_STATUSES = new Set(['paid', 'verified']);

export interface UnlockedKitGrantResult {
  ok: boolean;
  orderId: string;
  userId: string | null;
  grantedProjectIds: string[];
  grantedSlugs: string[];
  skippedParts: string[];
  alreadyGranted: boolean;
  errors: string[];
}

export interface UserUnlockedKitsResult {
  identifiers: Set<string>;
  unlockedSlugs: string[];
  entitlementSlugs: string[];
  paidOrderSlugs: string[];
  orderStatusByIdentifier: Record<string, string>;
  pendingOrderIdsToHeal: string[];
  ordersScanned: number;
  paidKitOrdersCount: number;
  entitlementRowsCount: number;
}

export interface LearnHubKitEntry {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  coverImage: string;
  difficulty: string;
  buildTime: string;
  productId: string | null;
  unlocked: boolean;
  orderStatus: string | null;
  stepProgress: {
    completedSteps: number[];
    completedCount: number;
    totalSteps: number;
    percent: number;
    isCompleted: boolean;
  };
  submissionStatus: string | null;
  certificateId: string | null;
}

export interface LearnHubPayload {
  kits: LearnHubKitEntry[];
  unlockedSlugs: string[];
  unlockedLabSlugs: string[];
  totalUnlocked: number;
  totalKits: number;
}

export interface LearnUnlockDiagnostic {
  userFound: boolean;
  userId: string | null;
  userEmail: string | null;
  targetSlug: string | null;
  entitlementRows: Array<{
    id: string;
    userId: string | null;
    projectId: string | null;
    projectSlug: string | null;
    schemaType: 'user_doc' | 'row_level';
    revoked: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string | null;
    paymentStatus: string;
    orderStatus: string;
    isPaid: boolean;
    hasKitItems: boolean;
    kitSlugs: string[];
    partItems: string[];
    missingEntitlement: boolean;
  }>;
  unlockedSlugs: string[];
  isTargetUnlocked: boolean | null;
  rootCauses: string[];
  recommendedAction: string | null;
}

function getSupabaseOrThrow(override?: any) {
  const sb = override || getSupabaseAdmin();
  if (!sb) {
    throw Object.assign(new Error('Supabase admin client is not configured.'), { status: 503 });
  }
  return sb;
}

function isMissingColError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes('column') && msg.includes('does not exist');
}

function extractOrderItems(order: Record<string, any> | null | undefined): any[] {
  if (!order || typeof order !== 'object') return [];
  const ordData = order.data && typeof order.data === 'object' ? order.data : {};
  if (Array.isArray(order.items) && order.items.length > 0) return order.items;
  if (Array.isArray(ordData.items) && ordData.items.length > 0) return ordData.items;
  return [];
}

export function isOrderConsideredPaid(order: Record<string, any> | null | undefined): boolean {
  if (!order || typeof order !== 'object') return false;
  const ordData = order.data && typeof order.data === 'object' ? order.data : {};
  const orderStatus = String(order.order_status ?? ordData.orderStatus ?? '').trim().toLowerCase();
  const paymentStatus = String(order.payment_status ?? ordData.paymentStatus ?? '').trim().toLowerCase();
  if (orderStatus === 'cancelled' || orderStatus === 'refunded') return false;
  return PAID_PAYMENT_STATUSES.has(paymentStatus) || PAID_ORDER_STATUSES.has(orderStatus);
}

function collectLower(values: Array<unknown>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const t = v.trim().toLowerCase();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

async function resolveKitItemToProject(
  supabase: any,
  item: Record<string, any>
): Promise<{
  isPart: boolean;
  projectId: string | null;
  projectSlug: string | null;
  productId: string | null;
  productSlug: string | null;
  title: string;
}> {
  const title = String(item.title || item.name || item.productName || 'STEM Item').trim();
  if (isOrderItemPureSparePart(item)) {
    return { isPart: true, projectId: null, projectSlug: null, productId: null, productSlug: null, title };
  }

  const rawItemType = String(item.itemType ?? item.item_type ?? '').trim().toLowerCase();
  const rawProductId = String(item.productId || item.product_id || item.itemId || item.item_id || '').trim();
  const rawProjectIdInput = String(item.projectId || item.project_id || '').trim();

  const candidateIds = collectLower([item.productId, item.product_id, item.itemId, item.item_id, item.id]);
  const candidateProjectIds = collectLower([item.projectId, item.project_id]);
  const candidateSlugs = collectLower([
    item.linkedProjectSlug,
    item.project_slug,
    item.projectSlug,
    item.productSlug,
    item.slug,
  ]);

  let matchedProduct: any = null;
  let matchedProject: any = null;

  // When item_type === 'project', resolve public.projects FIRST (product_id often holds projects.id on Android)
  if (rawItemType === 'project') {
    try {
      const projLookupId = rawProjectIdInput || rawProductId;
      if (projLookupId) {
        const { data } = await supabase.from('projects').select('*').eq('id', projLookupId).maybeSingle();
        if (data) matchedProject = data;
      }
      if (!matchedProject) {
        const projSlugs = [
          normalizeLabSlug(item.linkedProjectSlug),
          normalizeLabSlug(item.project_slug),
          normalizeLabSlug(item.projectSlug),
          normalizeLabSlug(item.productSlug),
          normalizeLabSlug(item.slug),
        ].filter(Boolean) as string[];
        for (const sl of projSlugs) {
          const { data } = await supabase.from('projects').select('*').eq('slug', sl).maybeSingle();
          if (data) {
            matchedProject = data;
            break;
          }
        }
      }
    } catch {
      // Soft lookup fallback
    }
  }

  // Try direct lookup in products if we have an id/slug (or synced productId from matchedProject)
  try {
    const prodIdCandidate =
      (rawItemType === 'project'
        ? String(
            item.syncedProductId ||
              item.synced_product_id ||
              matchedProject?.data?.productId ||
              matchedProject?.data?.linkedProjectProductId ||
              ''
          ).trim()
        : '') || rawProductId;

    if (prodIdCandidate && prodIdCandidate !== matchedProject?.id) {
      const { data } = await supabase.from('products').select('*').eq('id', prodIdCandidate).maybeSingle();
      if (data) matchedProduct = data;
    }
    if (!matchedProduct) {
      const rawSlug =
        normalizeLabSlug(matchedProject?.slug) ||
        normalizeLabSlug(item.productSlug) ||
        normalizeLabSlug(item.slug) ||
        normalizeLabSlug(item.linkedProjectSlug) ||
        normalizeLabSlug(item.project_slug) ||
        normalizeLabSlug(item.projectSlug);
      if (rawSlug) {
        const { data } = await supabase.from('products').select('*').eq('slug', rawSlug).maybeSingle();
        if (data) {
          const pData = data.data && typeof data.data === 'object' ? data.data : {};
          const pType = String(data.product_type || pData.product_type || pData.productType || '')
            .trim()
            .toLowerCase();
          if (!(rawItemType === 'project' && pType === 'part')) {
            matchedProduct = data;
          }
        }
      }
    }
  } catch {
    // Soft lookup fallback
  }

  // Strictly reject if authoritative product row says product_type === 'part' (UNLESS item_type === 'project')
  if (matchedProduct && rawItemType !== 'project') {
    const pData = matchedProduct.data && typeof matchedProduct.data === 'object' ? matchedProduct.data : {};
    const pType = String(matchedProduct.product_type || pData.product_type || pData.productType || '')
      .trim()
      .toLowerCase();
    if (pType === 'part') {
      return {
        isPart: true,
        projectId: null,
        projectSlug: null,
        productId: String(matchedProduct.id),
        productSlug: matchedProduct.slug || null,
        title: matchedProduct.name || title,
      };
    }
  }

  // Resolve matching project row in public.projects if not yet found
  if (!matchedProject) {
    try {
      const projectIdLookup = String(
        rawProjectIdInput ||
          matchedProduct?.data?.projectId ||
          matchedProduct?.data?.linkedProjectId ||
          (!matchedProduct ? rawProductId : '') ||
          ''
      ).trim();
      if (projectIdLookup) {
        const { data } = await supabase.from('projects').select('*').eq('id', projectIdLookup).maybeSingle();
        if (data) matchedProject = data;
      }
      if (!matchedProject) {
        const slugLookups = [
          normalizeLabSlug(item.linkedProjectSlug),
          normalizeLabSlug(item.project_slug),
          normalizeLabSlug(item.projectSlug),
          normalizeLabSlug(matchedProduct?.data?.linkedProjectSlug),
          normalizeLabSlug(matchedProduct?.data?.projectSlug),
          normalizeLabSlug(matchedProduct?.data?.project_slug),
          normalizeLabSlug(matchedProduct?.slug),
          normalizeLabSlug(item.productSlug),
          normalizeLabSlug(item.slug),
        ].filter(Boolean) as string[];
        for (const sl of slugLookups) {
          const { data } = await supabase.from('projects').select('*').eq('slug', sl).maybeSingle();
          if (data) {
            matchedProject = data;
            break;
          }
        }
      }

      // Auto-sync missing project row from authoritative kit product!
      if (!matchedProject && matchedProduct) {
        const syncRes = await syncProductKitToProject(supabase, matchedProduct);
        if (syncRes?.projectId) {
          matchedProject = {
            id: syncRes.projectId,
            slug: syncRes.slug,
            title: syncRes.title,
            status: syncRes.status,
          };
        }
      }
    } catch {
      // Non-fatal; fallback to item identifiers below
    }
  }

  const matchedProjData =
    matchedProject?.data && typeof matchedProject.data === 'object' ? matchedProject.data : {};

  // If project resolved first and matchedProduct wasn't found yet, try resolving synced product row
  if (matchedProject && !matchedProduct) {
    try {
      const syncedProdLookup = String(matchedProjData.productId || matchedProjData.linkedProductId || '').trim();
      if (syncedProdLookup) {
        const { data } = await supabase.from('products').select('*').eq('id', syncedProdLookup).maybeSingle();
        if (data) matchedProduct = data;
      }
      if (!matchedProduct && matchedProject.slug) {
        const { data } = await supabase
          .from('products')
          .select('*')
          .eq('slug', String(matchedProject.slug))
          .maybeSingle();
        if (data) {
          const pData = data.data && typeof data.data === 'object' ? data.data : {};
          const pType = String(data.product_type || pData.product_type || pData.productType || '')
            .trim()
            .toLowerCase();
          if (pType !== 'part') matchedProduct = data;
        }
      }
    } catch {
      // Non-fatal
    }
  }

  const resolvedProjectSlug =
    normalizeLabSlug(matchedProject?.slug) ||
    normalizeLabSlug(matchedProjData?.slug) ||
    normalizeLabSlug(matchedProduct?.data?.linkedProjectSlug) ||
    normalizeLabSlug(matchedProduct?.data?.projectSlug) ||
    normalizeLabSlug(matchedProduct?.data?.project_slug) ||
    normalizeLabSlug(item.linkedProjectSlug) ||
    normalizeLabSlug(item.project_slug) ||
    normalizeLabSlug(item.projectSlug) ||
    normalizeLabSlug(matchedProduct?.slug) ||
    normalizeLabSlug(item.productSlug) ||
    normalizeLabSlug(item.slug) ||
    null;

  const resolvedProjectId =
    String(
      matchedProject?.id ||
        matchedProduct?.data?.projectId ||
        matchedProduct?.data?.linkedProjectId ||
        candidateProjectIds[0] ||
        (rawItemType === 'project' ? rawProductId : '') ||
        matchedProduct?.id ||
        candidateIds[0] ||
        resolvedProjectSlug ||
        ''
    ).trim() || null;

  const hasKitSignal =
    Boolean(matchedProject) ||
    String(item.productType || item.product_type || '').toLowerCase() === 'kit' ||
    rawItemType === 'project' ||
    Boolean(matchedProduct && String(matchedProduct.product_type || '').toLowerCase() === 'kit') ||
    Boolean(normalizeLabSlug(item.linkedProjectSlug || item.project_slug || item.projectSlug));

  if (!hasKitSignal && candidateSlugs.length === 0) {
    return { isPart: true, projectId: null, projectSlug: null, productId: null, productSlug: null, title };
  }

  return {
    isPart: false,
    projectId: resolvedProjectId,
    projectSlug: resolvedProjectSlug,
    productId: matchedProduct
      ? String(matchedProduct.id)
      : matchedProjData?.productId
      ? String(matchedProjData.productId)
      : rawItemType !== 'project'
      ? candidateIds[0] || null
      : null,
    productSlug: matchedProduct?.slug ? String(matchedProduct.slug) : normalizeLabSlug(item.productSlug || item.slug),
    title: String(matchedProject?.title || matchedProduct?.name || title),
  };
}

/**
 * Idempotently grants Kit-Only Learn Guide entitlements in `public.user_entitlements`
 * for a confirmed/paid order. Safely handles BOTH user-doc (`id = userId`) and row-level
 * (`user_id, project_id`) table schemas without throwing on duplicates.
 */
export async function grantKitEntitlementsForOrder(
  supabaseOverride: any,
  orderOrId: string | Record<string, any>
): Promise<UnlockedKitGrantResult> {
  const supabase = getSupabaseOrThrow(supabaseOverride);
  let order: Record<string, any> | null = null;
  let orderId = '';

  if (typeof orderOrId === 'string') {
    orderId = orderOrId.trim();
    const { data, error } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
    if (error) {
      return {
        ok: false,
        orderId,
        userId: null,
        grantedProjectIds: [],
        grantedSlugs: [],
        skippedParts: [],
        alreadyGranted: false,
        errors: [String(error.message || 'Failed to load order.')],
      };
    }
    order = data;
  } else if (orderOrId && typeof orderOrId === 'object') {
    order = orderOrId;
    orderId = String(order.id || order.orderNumber || '').trim();
  }

  if (!order) {
    return {
      ok: false,
      orderId,
      userId: null,
      grantedProjectIds: [],
      grantedSlugs: [],
      skippedParts: [],
      alreadyGranted: false,
      errors: [`Order ${orderId || '(empty)'} not found.`],
    };
  }

  const ordData = order.data && typeof order.data === 'object' ? order.data : {};
  const userId = String(order.user_id || ordData.userId || '').trim() || null;
  if (!userId) {
    return {
      ok: false,
      orderId,
      userId: null,
      grantedProjectIds: [],
      grantedSlugs: [],
      skippedParts: [],
      alreadyGranted: false,
      errors: ['Order has no associated user_id.'],
    };
  }

  const items = extractOrderItems(order);
  const grantedProjectIds: string[] = [];
  const grantedSlugs: string[] = [];
  const skippedParts: string[] = [];
  const errors: string[] = [];
  const nowIso = new Date().toISOString();

  const kitsToGrant: Array<{
    projectId: string;
    projectSlug: string;
    productId: string | null;
    title: string;
  }> = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const resolved = await resolveKitItemToProject(supabase, item);
    if (resolved.isPart) {
      skippedParts.push(resolved.title);
      continue;
    }
    if (!resolved.projectId && !resolved.projectSlug) {
      continue;
    }
    const projectId = resolved.projectId || resolved.projectSlug!;
    const projectSlug = resolved.projectSlug || resolved.projectId!;
    if (!kitsToGrant.some((k) => k.projectId === projectId && k.projectSlug === projectSlug)) {
      kitsToGrant.push({
        projectId,
        projectSlug,
        productId: resolved.productId,
        title: resolved.title,
      });
    }
  }

  if (kitsToGrant.length === 0) {
    return {
      ok: true,
      orderId,
      userId,
      grantedProjectIds: [],
      grantedSlugs: [],
      skippedParts,
      alreadyGranted: false,
      errors,
    };
  }

  // Upsert user-doc style entitlement (`id = userId`) — used by Web storefront & /api/mobile/orders
  let userDocAlreadyHadAll = true;
  try {
    const { data: existingDoc, error: fetchDocErr } = await supabase
      .from('user_entitlements')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (!fetchDocErr) {
      const existingData =
        existingDoc?.data && typeof existingDoc.data === 'object' ? { ...existingDoc.data } : {};
      const nextIds = new Set<string>(
        Array.isArray(existingData.projectIds) ? existingData.projectIds.map((v: any) => String(v)) : []
      );
      const nextProjects: Record<string, any> =
        existingData.projects && typeof existingData.projects === 'object'
          ? { ...existingData.projects }
          : {};

      for (const kit of kitsToGrant) {
        const hadId = nextIds.has(kit.projectId) || nextIds.has(kit.projectSlug);
        const hadMap =
          nextProjects[kit.projectId]?.granted === true ||
          nextProjects[kit.projectSlug]?.granted === true;
        if (!hadId || !hadMap) {
          userDocAlreadyHadAll = false;
        }
        nextIds.add(kit.projectId);
        nextIds.add(kit.projectSlug);
        if (kit.productId) nextIds.add(kit.productId);

        const grantEntry = {
          granted: true,
          grantedAt: nowIso,
          sourceOrderId: orderId || null,
          productId: kit.productId || null,
          projectId: kit.projectId,
          projectSlug: kit.projectSlug,
          projectTitle: kit.title,
          product_type: 'kit',
        };
        nextProjects[kit.projectId] = grantEntry;
        nextProjects[kit.projectSlug] = grantEntry;
      }

      const payloadData = {
        ...existingData,
        userId,
        projectIds: Array.from(nextIds),
        projects: nextProjects,
        updatedAt: nowIso,
      };

      const fullRow = {
        id: userId,
        user_id: userId,
        data: payloadData,
        updated_at: nowIso,
      };
      const fallbackRow = {
        id: userId,
        data: payloadData,
        updated_at: nowIso,
      };

      const upsertRes = await supabase.from('user_entitlements').upsert(fullRow);
      if (upsertRes.error && isMissingColError(upsertRes.error)) {
        const retryRes = await supabase.from('user_entitlements').upsert(fallbackRow);
        if (retryRes.error) throw retryRes.error;
      } else if (upsertRes.error) {
        // Table might require row-level `project_id` NOT NULL — try row-level inserts below
        errors.push(`user_doc upsert skipped: ${upsertRes.error.message}`);
      }
    }
  } catch (err: any) {
    errors.push(`user_doc entitlement write error: ${err?.message || err}`);
  }

  // Also attempt row-level upsert (`ent_{userId}_{projectId}`) when schema supports `project_id`
  let rowLevelCount = 0;
  for (const kit of kitsToGrant) {
    grantedProjectIds.push(kit.projectId);
    grantedSlugs.push(kit.projectSlug);
    const safeRowId = `ent_${userId}_${kit.projectSlug}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const rowData = {
      userId,
      projectId: kit.projectId,
      projectSlug: kit.projectSlug,
      linkedProjectSlug: kit.projectSlug,
      productId: kit.productId,
      projectTitle: kit.title,
      product_type: 'kit',
      sourceOrderId: orderId || null,
      granted: true,
      grantedAt: nowIso,
    };
    const rowPayload = {
      id: safeRowId,
      user_id: userId,
      project_id: kit.projectId,
      status: 'active',
      data: rowData,
      updated_at: nowIso,
    };
    try {
      const { error: rowErr } = await supabase.from('user_entitlements').upsert(rowPayload);
      if (!rowErr) {
        rowLevelCount += 1;
      } else if (!isMissingColError(rowErr) && !/duplicate|23505/i.test(String(rowErr.message || ''))) {
        // Ignore gracefully when schema only allows 1 doc per user_id
      }
    } catch {
      // Non-fatal fallback
    }
  }

  return {
    ok: errors.length === 0 || grantedSlugs.length > 0 || rowLevelCount > 0,
    orderId,
    userId,
    grantedProjectIds,
    grantedSlugs,
    skippedParts,
    alreadyGranted: userDocAlreadyHadAll && kitsToGrant.length > 0,
    errors,
  };
}

/**
 * Dual-source unlock resolver merging:
 * 1) `public.user_entitlements` (queries BOTH `user_id = userId` AND `id = userId`)
 * 2) Paid/confirmed non-cancelled `public.orders` (checks BOTH `order.items` AND `order.data.items`)
 * Strictly rejects pure spare parts (`product_type = 'part'`).
 * Auto-heals missing `user_entitlements` records for paid kit orders in the background.
 */
export async function resolveUserUnlockedKits(
  supabaseOverride: any,
  userId: string,
  options: { autoHeal?: boolean } = {}
): Promise<UserUnlockedKitsResult> {
  const supabase = getSupabaseOrThrow(supabaseOverride);
  const autoHeal = options.autoHeal !== false;

  const identifiers = new Set<string>();
  const entitlementIds = new Set<string>();
  const entitlementSlugsSet = new Set<string>();
  const paidOrderSlugsSet = new Set<string>();
  const orderStatusByIdentifier: Record<string, string> = {};
  const pendingOrderIdsToHeal: string[] = [];

  if (!userId) {
    return {
      identifiers,
      unlockedSlugs: [],
      entitlementSlugs: [],
      paidOrderSlugs: [],
      orderStatusByIdentifier,
      pendingOrderIdsToHeal,
      ordersScanned: 0,
      paidKitOrdersCount: 0,
      entitlementRowsCount: 0,
    };
  }

  // 1. Read user_entitlements matching BOTH user_id and id (handles both schemas!)
  const entRowsMap = new Map<string, any>();
  try {
    const [byUserId, byId] = await Promise.all([
      supabase.from('user_entitlements').select('*').eq('user_id', userId),
      supabase.from('user_entitlements').select('*').eq('id', userId).maybeSingle(),
    ]);
    if (Array.isArray(byUserId.data)) {
      for (const r of byUserId.data) {
        if (r?.id) entRowsMap.set(String(r.id), r);
      }
    }
    if (byId.data?.id) {
      entRowsMap.set(String(byId.data.id), byId.data);
    }
  } catch {
    // Fallback single query on id if user_id column does not exist
    try {
      const byId = await supabase.from('user_entitlements').select('*').eq('id', userId).maybeSingle();
      if (byId.data?.id) entRowsMap.set(String(byId.data.id), byId.data);
    } catch {
      // Ignore gracefully
    }
  }

  for (const row of entRowsMap.values()) {
    if (row.status && String(row.status).toLowerCase() === 'revoked') continue;
    const d = row.data && typeof row.data === 'object' ? row.data : {};
    if (String(d.product_type || d.productType || '').toLowerCase() === 'part') continue;

    const addEntId = (val: unknown, isSlugHint = false) => {
      const clean = typeof val === 'string' ? val.trim() : '';
      if (!clean) return;
      const lower = clean.toLowerCase();
      identifiers.add(lower);
      entitlementIds.add(lower);
      if (isSlugHint) entitlementSlugsSet.add(clean);
    };

    if (row.project_id) addEntId(String(row.project_id), false);
    if (d.projectId) addEntId(String(d.projectId), false);
    if (d.productId) addEntId(String(d.productId), false);
    if (d.projectSlug) addEntId(String(d.projectSlug), true);
    if (d.linkedProjectSlug) addEntId(String(d.linkedProjectSlug), true);

    if (Array.isArray(d.projectIds)) {
      for (const pid of d.projectIds) {
        addEntId(String(pid || ''), false);
      }
    }
    if (d.projects && typeof d.projects === 'object') {
      for (const [key, val] of Object.entries(d.projects)) {
        const entry = val as any;
        if (entry?.granted !== true) continue;
        if (String(entry?.product_type || entry?.productType || '').toLowerCase() === 'part') continue;
        addEntId(key, Boolean(entry?.projectSlug && String(entry.projectSlug).toLowerCase() === key.toLowerCase()));
        if (entry?.projectSlug) addEntId(String(entry.projectSlug), true);
        if (entry?.projectId) addEntId(String(entry.projectId), false);
        if (entry?.productId) addEntId(String(entry.productId), false);
      }
    }
  }

  // 2. Read user orders (top-level items AND data.items)
  let orderRows: any[] = [];
  try {
    const res = await supabase
      .from('orders')
      .select('id, user_id, payment_status, order_status, items, data')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (res.error && isMissingColError(res.error)) {
      const retry = await supabase
        .from('orders')
        .select('id, user_id, payment_status, order_status, data')
        .eq('user_id', userId)
        .limit(100);
      orderRows = Array.isArray(retry.data) ? retry.data : [];
    } else if (Array.isArray(res.data)) {
      orderRows = res.data;
    }
  } catch {
    orderRows = [];
  }

  let paidKitOrdersCount = 0;

  // Hydrate any legacy unhydrated `item_type = 'project'` or kit order items with canonical project slugs/IDs
  const hydratedOrderRows = await hydrateOrdersWithProjectSlugs(supabase, orderRows);

  for (const order of hydratedOrderRows) {
    const ordData = order.data && typeof order.data === 'object' ? order.data : {};
    const orderStatus = String(order.order_status || ordData.orderStatus || '').trim().toLowerCase();
    const paymentStatus = String(order.payment_status || ordData.paymentStatus || '').trim().toLowerCase();
    const paid = isOrderConsideredPaid(order);
    const items = extractOrderItems(order);
    let orderHasKit = false;
    let orderMissingEnt = false;

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (isOrderItemPureSparePart(item)) continue;

      const explicitSlug =
        normalizeLabSlug(item.linkedProjectSlug) ||
        normalizeLabSlug(item.project_slug) ||
        normalizeLabSlug(item.projectSlug) ||
        normalizeLabSlug(item.productSlug) ||
        normalizeLabSlug(item.slug);

      const candidateKeys = collectLower([
        item.linkedProjectSlug,
        item.project_slug,
        item.projectSlug,
        item.projectId,
        item.project_id,
        item.syncedProductId,
        item.synced_product_id,
        item.productId,
        item.product_id,
        item.itemId,
        item.item_id,
        item.productSlug,
        item.slug,
      ]);

      if (candidateKeys.length === 0) continue;
      orderHasKit = true;

      const statusLabel = paid
        ? orderStatus || paymentStatus || 'paid'
        : paymentStatus === 'verification_pending'
        ? 'verification_pending'
        : paymentStatus === 'rejected'
        ? 'rejected'
        : orderStatus === 'cancelled'
        ? 'cancelled'
        : 'pending';

      for (const ck of candidateKeys) {
        if (!orderStatusByIdentifier[ck] || paid) {
          orderStatusByIdentifier[ck] = statusLabel;
        }
      }

      if (paid) {
        const coveredByEnt = candidateKeys.some((ck) => entitlementIds.has(ck));
        if (!coveredByEnt) orderMissingEnt = true;

        for (const ck of candidateKeys) identifiers.add(ck);
        if (explicitSlug) paidOrderSlugsSet.add(explicitSlug);
      }
    }

    if (paid && orderHasKit) {
      paidKitOrdersCount += 1;
      if (orderMissingEnt && order.id) {
        pendingOrderIdsToHeal.push(String(order.id));
      }
    }
  }

  // Await synchronous auto-heal for paid kit orders missing user_entitlements rows
  if (autoHeal && pendingOrderIdsToHeal.length > 0) {
    const healResults = await Promise.all(
      pendingOrderIdsToHeal.slice(0, 5).map((healOrderId) =>
        grantKitEntitlementsForOrder(supabase, healOrderId).catch((err) => {
          console.warn('[Entitlements] auto-heal skipped for order', healOrderId, err?.message || err);
          return null;
        })
      )
    );
    for (const hr of healResults) {
      if (!hr || !hr.ok) continue;
      for (const pid of hr.grantedProjectIds) {
        if (pid) identifiers.add(pid.toLowerCase());
      }
      for (const sl of hr.grantedSlugs) {
        if (sl) {
          identifiers.add(sl.toLowerCase());
          entitlementSlugsSet.add(sl);
          paidOrderSlugsSet.add(sl);
        }
      }
    }
  }

  const mergedSlugs = new Set<string>();
  const seenLower = new Set<string>();
  for (const s of [...entitlementSlugsSet, ...paidOrderSlugsSet]) {
    const low = s.toLowerCase();
    if (seenLower.has(low)) continue;
    seenLower.add(low);
    mergedSlugs.add(s);
  }

  return {
    identifiers,
    unlockedSlugs: Array.from(mergedSlugs),
    entitlementSlugs: Array.from(entitlementSlugsSet),
    paidOrderSlugs: Array.from(paidOrderSlugsSet),
    orderStatusByIdentifier,
    pendingOrderIdsToHeal,
    ordersScanned: orderRows.length,
    paidKitOrdersCount,
    entitlementRowsCount: entRowsMap.size,
  };
}

function itemNeedsProjectHydration(item: Record<string, any> | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  if (isOrderItemPureSparePart(item)) return false;
  const iType = String(item.itemType ?? item.item_type ?? '').trim().toLowerCase();
  const pType = String(item.productType ?? item.product_type ?? '').trim().toLowerCase();
  const hasExplicitSlug = Boolean(
    normalizeLabSlug(item.project_slug) ||
      normalizeLabSlug(item.projectSlug) ||
      normalizeLabSlug(item.linkedProjectSlug)
  );
  const hasProjectId = Boolean(String(item.projectId ?? item.project_id ?? '').trim());
  if (iType === 'project') {
    return !hasExplicitSlug || !hasProjectId || pType === 'part' || pType !== 'kit';
  }
  if (pType === 'kit' || hasExplicitSlug || hasProjectId) {
    return !hasExplicitSlug || !hasProjectId;
  }
  // Also inspect untyped non-part items that carry a product/item ID in case product_id is a projects.id
  return Boolean(String(item.productId ?? item.product_id ?? item.itemId ?? item.item_id ?? '').trim());
}

/**
 * Hydrates order items in-memory from public.projects & public.products so legacy/corrupted
 * orders (e.g. item_type='project' with product_type='part' and project_slug=null)
 * always expose canonical project_slug, linkedProjectSlug, projectId, and product_type='kit'.
 */
export async function hydrateOrdersWithProjectSlugs<T extends Record<string, any>>(
  supabaseOverride: any,
  orders: T[]
): Promise<T[]> {
  if (!Array.isArray(orders) || orders.length === 0) return orders;

  const anyNeedsHydration = orders.some((order) => {
    const topItems = Array.isArray(order?.items) ? order.items : [];
    const dataItems = Array.isArray(order?.data?.items) ? order.data.items : [];
    return topItems.some(itemNeedsProjectHydration) || dataItems.some(itemNeedsProjectHydration);
  });

  if (!anyNeedsHydration) return orders;

  const supabase = getSupabaseOrThrow(supabaseOverride);
  const [projectsRes, productsRes] = await Promise.all([
    supabase.from('projects').select('id, slug, title, status, data').limit(500),
    supabase.from('products').select('id, slug, name, product_type, status, data').limit(500),
  ]);

  const rawProjects = Array.isArray(projectsRes.data) ? projectsRes.data : [];
  const rawProducts = Array.isArray(productsRes.data) ? productsRes.data : [];

  const projectById = new Map<string, any>();
  const projectBySlug = new Map<string, any>();
  for (const p of rawProjects) {
    if (!p) continue;
    if (p.id) projectById.set(String(p.id).trim().toLowerCase(), p);
    const pData = p.data && typeof p.data === 'object' ? p.data : {};
    const sl = normalizeLabSlug(p.slug || pData.slug);
    if (sl) projectBySlug.set(sl.toLowerCase(), p);
  }

  const productById = new Map<string, any>();
  const productBySlug = new Map<string, any>();
  for (const prod of rawProducts) {
    if (!prod) continue;
    const d = prod.data && typeof prod.data === 'object' ? prod.data : {};
    const pType = String(prod.product_type || d.product_type || d.productType || '').trim().toLowerCase();
    if (prod.id) productById.set(String(prod.id).trim().toLowerCase(), prod);
    const sl = normalizeLabSlug(prod.slug || d.slug);
    if (sl && pType !== 'part') {
      productBySlug.set(sl.toLowerCase(), prod);
    }
    const linked = normalizeLabSlug(d.linkedProjectSlug || d.projectSlug || d.project_slug);
    if (linked && pType !== 'part') {
      productBySlug.set(linked.toLowerCase(), prod);
    }
  }

  const hydrateItem = (rawItem: any) => {
    if (!rawItem || typeof rawItem !== 'object') return rawItem;
    if (isOrderItemPureSparePart(rawItem)) return rawItem;

    const iType = String(rawItem.itemType ?? rawItem.item_type ?? '').trim().toLowerCase();
    const rawProductId = String(rawItem.productId ?? rawItem.product_id ?? rawItem.itemId ?? rawItem.item_id ?? '').trim();
    const rawProjectId = String(rawItem.projectId ?? rawItem.project_id ?? '').trim();

    let matchedProd = rawProductId ? productById.get(rawProductId.toLowerCase()) || null : null;
    let matchedProj =
      (rawProjectId ? projectById.get(rawProjectId.toLowerCase()) || null : null) ||
      (rawProductId ? projectById.get(rawProductId.toLowerCase()) || null : null);

    // Respect authoritative spare-part classification ONLY if item_type is NOT 'project'
    if (matchedProd && iType !== 'project') {
      const pd = matchedProd.data && typeof matchedProd.data === 'object' ? matchedProd.data : {};
      const pt = String(matchedProd.product_type || pd.product_type || pd.productType || '').trim().toLowerCase();
      if (pt === 'part' && !matchedProj) {
        return {
          ...rawItem,
          productType: 'part',
          product_type: 'part',
          projectSlug: null,
          project_slug: null,
          linkedProjectSlug: null,
          projectId: null,
          project_id: null,
        };
      }
    }

    if (!matchedProj && matchedProd) {
      const pd = matchedProd.data && typeof matchedProd.data === 'object' ? matchedProd.data : {};
      const linkedProjId = String(pd.projectId || pd.linkedProjectId || '').trim().toLowerCase();
      const linkedProjSlug =
        normalizeLabSlug(pd.linkedProjectSlug || pd.projectSlug || pd.project_slug || matchedProd.slug)?.toLowerCase() || '';
      matchedProj =
        (linkedProjId ? projectById.get(linkedProjId) || null : null) ||
        (linkedProjSlug ? projectBySlug.get(linkedProjSlug) || null : null);
    }

    if (!matchedProj) {
      const candidateSlugs = [
        normalizeLabSlug(rawItem.linkedProjectSlug),
        normalizeLabSlug(rawItem.project_slug),
        normalizeLabSlug(rawItem.projectSlug),
        normalizeLabSlug(rawItem.productSlug),
        normalizeLabSlug(rawItem.slug),
      ].filter(Boolean) as string[];
      for (const sl of candidateSlugs) {
        const hit = projectBySlug.get(sl.toLowerCase());
        if (hit) {
          matchedProj = hit;
          break;
        }
      }
    }

    if (!matchedProj && iType !== 'project') {
      return rawItem;
    }

    const projData = matchedProj?.data && typeof matchedProj.data === 'object' ? matchedProj.data : {};
    if (matchedProj && !matchedProd) {
      const syncedProdId = String(projData.productId || projData.linkedProductId || '').trim().toLowerCase();
      const projSlugKey = normalizeLabSlug(matchedProj.slug || projData.slug)?.toLowerCase() || '';
      matchedProd =
        (syncedProdId ? productById.get(syncedProdId) || null : null) ||
        (projSlugKey ? productBySlug.get(projSlugKey) || null : null);
    }

    const resolvedSlug =
      normalizeLabSlug(matchedProj?.slug) ||
      normalizeLabSlug(projData.slug) ||
      normalizeLabSlug(rawItem.linkedProjectSlug) ||
      normalizeLabSlug(rawItem.project_slug) ||
      normalizeLabSlug(rawItem.projectSlug) ||
      normalizeLabSlug(matchedProd?.data?.linkedProjectSlug) ||
      normalizeLabSlug(matchedProd?.slug) ||
      normalizeLabSlug(rawItem.productSlug) ||
      normalizeLabSlug(rawItem.slug) ||
      null;

    const resolvedProjectId =
      String(matchedProj?.id || rawProjectId || (iType === 'project' ? rawProductId : '')).trim() || null;
    const resolvedSyncedProdId = matchedProd ? String(matchedProd.id) : rawItem.syncedProductId || rawItem.synced_product_id || null;

    if (!resolvedSlug && !resolvedProjectId) return rawItem;

    return {
      ...rawItem,
      productType: 'kit',
      product_type: 'kit',
      projectId: resolvedProjectId,
      project_id: resolvedProjectId,
      projectSlug: resolvedSlug,
      project_slug: resolvedSlug,
      linkedProjectSlug: resolvedSlug,
      slug: normalizeLabSlug(rawItem.slug) || resolvedSlug || undefined,
      productSlug:
        normalizeLabSlug(rawItem.productSlug) ||
        normalizeLabSlug(matchedProd?.slug) ||
        resolvedSlug ||
        undefined,
      ...(resolvedSyncedProdId
        ? { syncedProductId: resolvedSyncedProdId, synced_product_id: resolvedSyncedProdId }
        : {}),
    };
  };

  return orders.map((order) => {
    if (!order || typeof order !== 'object') return order;
    const nextOrder: Record<string, any> = { ...order };
    if (Array.isArray(order.items)) {
      nextOrder.items = order.items.map(hydrateItem);
    }
    if (order.data && typeof order.data === 'object' && Array.isArray(order.data.items)) {
      nextOrder.data = {
        ...order.data,
        items: order.data.items.map(hydrateItem),
      };
    }
    return nextOrder as T;
  });
}

/**
 * Builds the authoritative Learn Hub payload used by BOTH Web `/api/learn` and Mobile `/api/mobile/learn`.
 */
export async function buildUserLearnHubPayload(
  supabaseOverride: any,
  userId: string | null,
  options: { isAdmin?: boolean; autoHeal?: boolean } = {}
): Promise<LearnHubPayload> {
  const supabase = getSupabaseOrThrow(supabaseOverride);

  const [projectsRes, productsRes, unlockedInfo, progressRes, subsRes, certsRes] = await Promise.all([
    supabase.from('projects').select('*').order('updated_at', { ascending: false }).limit(200),
    supabase.from('products').select('id, slug, name, product_type, status, data').limit(300),
    userId
      ? resolveUserUnlockedKits(supabase, userId, { autoHeal: options.autoHeal })
      : Promise.resolve(null),
    userId
      ? supabase.from('user_progress').select('*').eq('user_id', userId).limit(200)
      : Promise.resolve({ data: [] }),
    userId
      ? supabase.from('submissions').select('id, project_id, project_slug, status, certificate_id, data, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(200)
      : Promise.resolve({ data: [] }),
    userId
      ? supabase.from('certificates').select('id, certificate_id, project_id, project_slug, data').eq('user_id', userId).limit(200)
      : Promise.resolve({ data: [] }),
  ]);

  const rawProjects = Array.isArray(projectsRes.data) ? projectsRes.data : [];
  const rawProducts = Array.isArray(productsRes.data) ? productsRes.data : [];

  // Map products by slug and id for reverse lookup (linkedProductId / product_type check)
  const productBySlug = new Map<string, any>();
  const productById = new Map<string, any>();
  for (const prod of rawProducts) {
    const pData = prod.data && typeof prod.data === 'object' ? prod.data : {};
    if (prod.id) productById.set(String(prod.id).toLowerCase(), prod);
    if (prod.slug) productBySlug.set(String(prod.slug).toLowerCase(), prod);
    const linked = normalizeLabSlug(pData.linkedProjectSlug || pData.projectSlug || pData.project_slug);
    if (linked) productBySlug.set(linked.toLowerCase(), prod);
  }

  const progressMap = new Map<string, any>();
  for (const pr of Array.isArray(progressRes.data) ? progressRes.data : []) {
    const d = pr.data && typeof pr.data === 'object' ? pr.data : {};
    const keys = collectLower([pr.project_id, pr.project_slug, d.projectId, d.projectSlug]);
    for (const k of keys) progressMap.set(k, { ...d, ...pr });
  }

  const subMap = new Map<string, any>();
  for (const sb of Array.isArray(subsRes.data) ? subsRes.data : []) {
    const d = sb.data && typeof sb.data === 'object' ? sb.data : {};
    const keys = collectLower([sb.project_slug, sb.project_id, d.projectSlug, d.projectId]);
    for (const k of keys) {
      if (!subMap.has(k)) subMap.set(k, { status: sb.status || d.status, certificateId: sb.certificate_id || d.certificateId });
    }
  }

  const certMap = new Map<string, string>();
  for (const c of Array.isArray(certsRes.data) ? certsRes.data : []) {
    const d = c.data && typeof c.data === 'object' ? c.data : {};
    const certId = String(c.certificate_id || d.certificateId || c.id || '').trim();
    if (!certId) continue;
    const keys = collectLower([c.project_slug, c.project_id, d.projectSlug, d.projectId]);
    for (const k of keys) certMap.set(k, certId);
  }

  const identifiers = unlockedInfo?.identifiers || new Set<string>();
  const statusMap = unlockedInfo?.orderStatusByIdentifier || {};

  const kits: LearnHubKitEntry[] = [];
  const unlockedSlugs: string[] = [];

  for (const proj of rawProjects) {
    const pData = proj.data && typeof proj.data === 'object' ? proj.data : {};
    const status = String(proj.status || pData.status || 'published').toLowerCase();
    if (status === 'draft' || status === 'archived') continue;

    // Strict Kit-Only guard: never include a spare part in Learn hub
    const declaredProjType = String(pData.product_type || pData.productType || '').toLowerCase();
    if (declaredProjType === 'part') continue;

    const projSlug = String(proj.slug || pData.slug || '').trim();
    const projId = String(proj.id || '').trim();
    if (!projSlug) continue;

    const linkedProd =
      (pData.productId ? productById.get(String(pData.productId).toLowerCase()) : null) ||
      productBySlug.get(projSlug.toLowerCase()) ||
      null;
    const prodId = linkedProd ? String(linkedProd.id) : pData.productId ? String(pData.productId) : null;
    const prodSlug = linkedProd?.slug ? String(linkedProd.slug) : null;
    const linkedProdData = linkedProd?.data && typeof linkedProd.data === 'object' ? linkedProd.data : {};
    if (String(linkedProd?.product_type || linkedProdData.product_type || '').toLowerCase() === 'part') {
      continue;
    }

    const matchKeys = collectLower([
      projId,
      projSlug,
      prodId,
      prodSlug,
      linkedProdData.linkedProjectSlug,
      linkedProdData.projectSlug,
      linkedProdData.project_slug,
    ]);

    const unlocked = Boolean(options.isAdmin) || matchKeys.some((k) => identifiers.has(k));
    if (unlocked) {
      unlockedSlugs.push(projSlug);
    }

    const orderStatus =
      matchKeys.map((k) => statusMap[k]).find(Boolean) || (unlocked ? 'unlocked' : null);

    const prog = matchKeys.map((k) => progressMap.get(k)).find(Boolean);
    const rawCompleted = Array.isArray(prog?.completedSteps)
      ? prog.completedSteps
      : Array.isArray(prog?.data?.completedSteps)
      ? prog.data.completedSteps
      : [];
    const completedSteps = rawCompleted
      .map((s: any) => Number(s))
      .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 5);
    const uniqueCompleted = Array.from(new Set<number>(completedSteps));

    const certId = matchKeys.map((k) => certMap.get(k)).find(Boolean) || null;
    const subInfo = matchKeys.map((k) => subMap.get(k)).find(Boolean);
    const subStatus = certId ? 'approved' : subInfo?.status ? String(subInfo.status) : null;
    const completedCount = certId ? 5 : uniqueCompleted.length;

    kits.push({
      id: projId,
      slug: projSlug,
      title: String(proj.title || pData.title || projSlug),
      shortDescription: String(pData.shortDescription || pData.description || ''),
      coverImage: String(pData.coverImage || pData.thumbnail || pData.image || ''),
      difficulty: String(pData.difficulty || 'Beginner'),
      buildTime: String(pData.buildTime || ''),
      productId: prodId,
      unlocked,
      orderStatus,
      stepProgress: {
        completedSteps: uniqueCompleted,
        completedCount,
        totalSteps: 5,
        percent: Math.round((completedCount / 5) * 100),
        isCompleted: completedCount >= 5 || Boolean(certId),
      },
      submissionStatus: subStatus,
      certificateId: certId || subInfo?.certificateId || null,
    });
  }

  return {
    kits,
    unlockedSlugs,
    unlockedLabSlugs: unlockedSlugs,
    totalUnlocked: unlockedSlugs.length,
    totalKits: kits.length,
  };
}

/**
 * Diagnostic helper explaining exactly why a user's Learn Guide is locked or unlocked.
 * Used by the Admin AI Copilot Tier-1 `diagnose_user_learn_unlock` tool.
 */
export async function diagnoseUserLearnUnlock(
  supabaseOverride: any,
  params: { userEmailOrId: string; orderIdOrSlug?: string }
): Promise<LearnUnlockDiagnostic> {
  const supabase = getSupabaseOrThrow(supabaseOverride);
  const query = String(params.userEmailOrId || '').trim();
  const target = String(params.orderIdOrSlug || '').trim();
  const rootCauses: string[] = [];

  // Locate user by id or email
  let userRow: any = null;
  const { data: userById } = await supabase.from('users').select('id, email, data').eq('id', query).maybeSingle();
  if (userById) {
    userRow = userById;
  } else {
    const { data: usersList } = await supabase.from('users').select('id, email, data').limit(500);
    userRow = (usersList || []).find(
      (u: any) => String(u.email || '').trim().toLowerCase() === query.toLowerCase()
    );
  }

  if (!userRow) {
    return {
      userFound: false,
      userId: null,
      userEmail: query.includes('@') ? query : null,
      targetSlug: target || null,
      entitlementRows: [],
      orders: [],
      unlockedSlugs: [],
      isTargetUnlocked: null,
      rootCauses: [`No user matching "${query}" was found in public.users.`],
      recommendedAction: 'Confirm the customer email or Firebase/Supabase UID.',
    };
  }

  const userId = String(userRow.id);
  const [byUserIdRes, byIdRes, ordersRes, resolved] = await Promise.all([
    supabase.from('user_entitlements').select('*').eq('user_id', userId),
    supabase.from('user_entitlements').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('orders')
      .select('id, user_id, payment_status, order_status, items, data')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
    resolveUserUnlockedKits(supabase, userId, { autoHeal: false }),
  ]);

  const entMap = new Map<string, any>();
  for (const r of Array.isArray(byUserIdRes.data) ? byUserIdRes.data : []) {
    if (r?.id) entMap.set(String(r.id), r);
  }
  if (byIdRes.data?.id) entMap.set(String(byIdRes.data.id), byIdRes.data);

  const entitlementRows: LearnUnlockDiagnostic['entitlementRows'] = Array.from(entMap.values()).map((r) => {
    const d = r.data && typeof r.data === 'object' ? r.data : {};
    return {
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : null,
      projectId: r.project_id ? String(r.project_id) : d.projectId ? String(d.projectId) : null,
      projectSlug: d.projectSlug || d.linkedProjectSlug || null,
      schemaType: String(r.id) === userId ? 'user_doc' : 'row_level',
      revoked: String(r.status || '').toLowerCase() === 'revoked',
    };
  });

  const orders: LearnUnlockDiagnostic['orders'] = [];
  let firstOrderToRepair: string | null = null;

  const hydratedDiagOrders = await hydrateOrdersWithProjectSlugs(
    supabase,
    Array.isArray(ordersRes.data) ? ordersRes.data : []
  );

  for (const o of hydratedDiagOrders) {
    const od = o.data && typeof o.data === 'object' ? o.data : {};
    const paymentStatus = String(o.payment_status || od.paymentStatus || 'pending').toLowerCase();
    const orderStatus = String(o.order_status || od.orderStatus || 'pending').toLowerCase();
    const isPaid = isOrderConsideredPaid(o);
    const items = extractOrderItems(o);

    const kitSlugs: string[] = [];
    const partItems: string[] = [];
    for (const item of items) {
      if (isOrderItemPureSparePart(item)) {
        partItems.push(String(item.title || item.name || item.slug || 'Part'));
      } else {
        const sl =
          normalizeLabSlug(item.linkedProjectSlug) ||
          normalizeLabSlug(item.project_slug) ||
          normalizeLabSlug(item.projectSlug) ||
          normalizeLabSlug(item.productSlug) ||
          normalizeLabSlug(item.slug) ||
          String(item.projectId || item.project_id || item.productId || item.product_id || item.itemId || 'kit');
        kitSlugs.push(sl);
      }
    }

    const missingEntitlement =
      isPaid &&
      kitSlugs.length > 0 &&
      resolved.pendingOrderIdsToHeal.includes(String(o.id));
    if (missingEntitlement && !firstOrderToRepair) {
      firstOrderToRepair = String(o.id);
    }

    orders.push({
      id: String(o.id),
      orderNumber: od.orderNumber || null,
      paymentStatus,
      orderStatus,
      isPaid,
      hasKitItems: kitSlugs.length > 0,
      kitSlugs,
      partItems,
      missingEntitlement,
    });
  }

  // Analyze exact root causes
  if (orders.length === 0) {
    rootCauses.push('User has zero orders in public.orders.');
  } else {
    const paidKitOrders = orders.filter((o) => o.isPaid && o.hasKitItems);
    const unpaidKitOrders = orders.filter((o) => !o.isPaid && o.hasKitItems);
    const partOnlyOrders = orders.filter((o) => o.isPaid && !o.hasKitItems && o.partItems.length > 0);

    if (paidKitOrders.length === 0 && partOnlyOrders.length > 0) {
      rootCauses.push('User only purchased Spare Parts (product_type="part"). Spare parts never unlock Learn Guides.');
    }
    if (paidKitOrders.length === 0 && unpaidKitOrders.length > 0) {
      rootCauses.push(
        `Kit order(s) exist (${unpaidKitOrders.map((o) => `${o.id}: ${o.paymentStatus}`).join(', ')}) but payment is not yet confirmed.`
      );
    }
    if (firstOrderToRepair) {
      rootCauses.push(
        `Paid kit order "${firstOrderToRepair}" is missing a corresponding user_entitlements record.`
      );
    }
  }

  const targetLower = target.toLowerCase();
  const isTargetUnlocked = targetLower
    ? resolved.identifiers.has(targetLower) ||
      resolved.unlockedSlugs.some((s) => s.toLowerCase() === targetLower)
    : null;

  if (rootCauses.length === 0 && resolved.unlockedSlugs.length > 0) {
    rootCauses.push('No unlock blockage detected — Learn Guide entitlement is active.');
  }

  return {
    userFound: true,
    userId,
    userEmail: userRow.email ? String(userRow.email) : null,
    targetSlug: target || null,
    entitlementRows,
    orders,
    unlockedSlugs: resolved.unlockedSlugs,
    isTargetUnlocked,
    rootCauses,
    recommendedAction: firstOrderToRepair
      ? `Run propose_repair_order_entitlements({ orderId: "${firstOrderToRepair}" }) to repair missing kit entitlements.`
      : orders.some((o) => !o.isPaid && o.hasKitItems)
      ? 'Verify UPI payment in Admin → Orders & UTR queue (Tier 4 manual check).'
      : null,
  };
}
