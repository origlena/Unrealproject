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
    isApproved: doc.isApproved !== false && row?.is_approved !== false,
    isFeatured: doc.isFeatured !== false && row?.is_featured !== false,
    createdAt,
    ...(doc.updatedAt ? { updatedAt: String(doc.updatedAt) } : {}),
  };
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
    verifiedBuyer: Boolean(rawEmail),
    isApproved: true,
    isFeatured: true,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  const insertRes = await params.supabase
    .from('feedback')
    .insert({
      id,
      user_id: userId,
      user_email: rawEmail || null,
      is_approved: true,
      is_featured: true,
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
