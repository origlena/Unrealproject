import crypto from 'node:crypto';
import { rowToDocument } from './storePolicy.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface MobileFeedbackItem {
  id: string;
  rating: number;
  message: string;
  name: string;
  projectName: string;
  subject: string;
  isApproved: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt?: string;
}

export function normalizeFeedbackRecord(row: any): MobileFeedbackItem {
  const doc = row?.data && typeof row.data === 'object' ? rowToDocument(row) : row || {};
  const createdAt = String(
    doc.createdAt || doc.timestamp || row?.created_at || new Date().toISOString()
  );
  return {
    id: String(doc.id || row?.id || ''),
    rating: Math.min(5, Math.max(1, Math.round(Number(doc.rating ?? row?.rating ?? 5)))),
    message: String(doc.message || '').trim(),
    name: String(doc.name || 'Maker').trim(),
    projectName: String(doc.projectName || doc.kitBuilt || '').trim(),
    subject: String(doc.subject || '').trim(),
    isApproved: row?.is_approved === true && doc.isApproved !== false,
    isFeatured: row?.is_featured === true && doc.isFeatured !== false,
    createdAt,
    ...(doc.updatedAt ? { updatedAt: String(doc.updatedAt) } : {}),
  };
}

/**
 * Checks whether the given user has at least one real paid (non-refunded, non-test) order.
 * If targetNameOrId is provided, verifies at least one order line item matches that product/kit.
 * Fails closed (returns false) on any DB error or missing table.
 */
export async function hasPaidOrderForFeedback(
  supabase: any,
  userId: string,
  targetNameOrId?: string | null
): Promise<boolean> {
  const cleanUid = String(userId || '').trim();
  if (!cleanUid || !supabase || typeof supabase.from !== 'function') return false;
  try {
    const query = supabase.from('orders');
    if (!query || typeof query.select !== 'function') return false;
    const res = await query
      .select('id, user_id, payment_status, order_status, items, data')
      .eq('user_id', cleanUid)
      .limit(100);
    if (res?.error || !Array.isArray(res?.data)) return false;

    const target = String(targetNameOrId || '').trim().toLowerCase();

    for (const row of res.data) {
      const d = row?.data && typeof row.data === 'object' ? row.data : {};
      const payStatus = String(row?.payment_status ?? d.paymentStatus ?? '').trim().toLowerCase();
      const ordStatus = String(row?.order_status ?? d.orderStatus ?? '').trim().toLowerCase();
      if (payStatus !== 'paid' && payStatus !== 'verified') continue;
      if (ordStatus === 'cancelled' || ordStatus === 'refunded') continue;
      if (d.isTestOrder === true || d.is_test_order === true) continue;

      if (!target) return true;

      const rawItems = Array.isArray(row?.items) && row.items.length > 0
        ? row.items
        : Array.isArray(d.items)
          ? d.items
          : [];
      for (const item of rawItems) {
        const candidates = [
          item?.title,
          item?.name,
          item?.productName,
          item?.slug,
          item?.productSlug,
          item?.linkedProjectSlug,
          item?.productId,
          item?.product_id,
          item?.projectId,
          item?.project_id,
          item?.itemId,
        ]
          .filter(Boolean)
          .map((v) => String(v).trim().toLowerCase());
        if (candidates.some((c) => c === target || (c.length >= 4 && (c.includes(target) || target.includes(c))))) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function findExistingUserFeedback(
  supabase: any,
  userId: string,
  email?: string | null
): Promise<MobileFeedbackItem | null> {
  const cleanUid = String(userId || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanUid && !cleanEmail) return null;

  if (cleanUid) {
    try {
      const byUid = await supabase
        .from('feedback')
        .select('*')
        .eq('user_id', cleanUid)
        .order('created_at', { ascending: false })
        .limit(1);
      if (!byUid.error && Array.isArray(byUid.data) && byUid.data.length > 0) {
        return normalizeFeedbackRecord(byUid.data[0]);
      }
    } catch {
      // Fallback below
    }
  }

  if (cleanEmail) {
    try {
      const byEmail = await supabase
        .from('feedback')
        .select('*')
        .eq('user_email', cleanEmail)
        .order('created_at', { ascending: false })
        .limit(1);
      if (!byEmail.error && Array.isArray(byEmail.data) && byEmail.data.length > 0) {
        return normalizeFeedbackRecord(byEmail.data[0]);
      }
    } catch {
      // Fallback below
    }
  }

  try {
    const clauses: string[] = [];
    if (cleanUid) clauses.push(`data->>userId.eq.${cleanUid}`);
    if (cleanEmail) clauses.push(`data->>userEmail.eq.${cleanEmail}`);
    if (clauses.length > 0) {
      const fallback = await supabase
        .from('feedback')
        .select('*')
        .or(clauses.join(','))
        .limit(1);
      if (!fallback.error && Array.isArray(fallback.data) && fallback.data.length > 0) {
        return normalizeFeedbackRecord(fallback.data[0]);
      }
    }
  } catch {
    // Non-fatal
  }

  return null;
}

export async function listPublishedKitNames(supabase: any): Promise<string[]> {
  const seen = new Set<string>();
  const names: string[] = [];

  try {
    const res = await supabase
      .from('products')
      .select('id, name, status, product_type, data')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(150);

    if (!res.error && Array.isArray(res.data)) {
      for (const row of res.data) {
        const doc = row?.data && typeof row.data === 'object' ? row.data : {};
        const type = String(row.product_type || doc.productType || doc.product_type || '').toLowerCase();
        if (type === 'part') continue;
        const name = String(row.name || doc.name || '').trim();
        if (name && !seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase());
          names.push(name);
        }
      }
    }
  } catch {
    // Non-fatal
  }

  if (names.length === 0) {
    try {
      const res = await supabase
        .from('projects')
        .select('id, title, name, status, data')
        .eq('status', 'published')
        .limit(100);
      if (!res.error && Array.isArray(res.data)) {
        for (const row of res.data) {
          const doc = row?.data && typeof row.data === 'object' ? row.data : {};
          const name = String(row.title || row.name || doc.title || doc.name || '').trim();
          if (name && !seen.has(name.toLowerCase())) {
            seen.add(name.toLowerCase());
            names.push(name);
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return names;
}

export async function getUserFeedbackAndKits(params: {
  supabase: any;
  userId: string;
  userEmail?: string | null;
}) {
  const [existingReview, kits] = await Promise.all([
    findExistingUserFeedback(params.supabase, params.userId, params.userEmail),
    listPublishedKitNames(params.supabase),
  ]);

  return {
    existingReview,
    hasSubmitted: Boolean(existingReview),
    kits,
  };
}

export interface SubmitMobileFeedbackParams {
  supabase: any;
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  input: {
    rating?: unknown;
    message?: unknown;
    name?: unknown;
    projectName?: unknown;
    kitBuilt?: unknown;
    subject?: unknown;
    email?: unknown;
  };
}

export interface SubmitMobileFeedbackResult {
  ok: boolean;
  status: number;
  error?: string;
  data?: {
    review: MobileFeedbackItem;
  };
}

export async function submitMobileFeedback(
  params: SubmitMobileFeedbackParams
): Promise<SubmitMobileFeedbackResult> {
  const userId = String(params.userId || '').trim();
  if (!userId) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const rawRating = Number(params.input?.rating);
  if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
    return {
      ok: false,
      status: 400,
      error: 'Please choose a star rating between 1 and 5.',
    };
  }
  const rating = Math.round(rawRating);

  const message = String(params.input?.message ?? '').trim();
  if (message.length < 5 || message.length > 2000) {
    return {
      ok: false,
      status: 400,
      error: 'Please write a short review (5 to 2000 characters).',
    };
  }

  const rawEmail = String(params.input?.email ?? params.userEmail ?? '')
    .trim()
    .toLowerCase();
  if (rawEmail && (rawEmail.length > 160 || !EMAIL_REGEX.test(rawEmail))) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid email address.',
    };
  }

  const displayName =
    String(params.input?.name ?? params.userName ?? '').trim().slice(0, 80) || 'Maker';
  const projectName = String(
    params.input?.kitBuilt ?? params.input?.projectName ?? ''
  )
    .trim()
    .slice(0, 120);
  const subject =
    String(params.input?.subject ?? '').trim().slice(0, 120) || `${rating} Star Review`;

  const existing = await findExistingUserFeedback(
    params.supabase,
    userId,
    rawEmail || params.userEmail
  );
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'You have already submitted a review for this account.',
    };
  }

  const verifiedBuyer = await hasPaidOrderForFeedback(
    params.supabase,
    userId,
    projectName || null
  );

  const nowIso = new Date().toISOString();
  const id = `fb-${crypto.randomUUID()}`;
  const docData = {
    id,
    userId,
    userEmail: rawEmail || undefined,
    name: displayName,
    rating,
    message,
    projectName: projectName || undefined,
    subject,
    inquiryType: 'review',
    verifiedBuyer,
    isApproved: false,
    isFeatured: false,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  const insertRes = await params.supabase
    .from('feedback')
    .insert({
      id,
      user_id: userId,
      user_email: rawEmail || null,
      is_approved: false,
      is_featured: false,
      rating,
      data: docData,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();

  if (insertRes.error) {
    return {
      ok: false,
      status: 500,
      error: insertRes.error.message || 'Unable to submit your review right now.',
    };
  }

  return {
    ok: true,
    status: 201,
    data: {
      review: normalizeFeedbackRecord(insertRes.data || { id, ...docData }),
    },
  };
}
