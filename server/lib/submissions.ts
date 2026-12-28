import crypto from 'node:crypto';
import {
  DEFAULT_CERTIFICATE_CONFIG,
  issueCertificateServer,
  loadCertificateConfig,
  sanitizePublicCertificate,
} from './certificates.js';
import { resolveProjectCurriculumSteps, CurriculumStep } from './curriculum.js';
import { GuideStep, normalizeGuideSteps } from './guideSteps.js';
import { createNotification, notifyAdmins } from './notifications.js';
import { isOrderItemPureSparePart } from './orderLab.js';
import { STUDENT_UPLOADS_BUCKET } from './storage.js';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export const SUBMISSION_PHOTO_TTL_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
export const MAX_SUBMISSION_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
export const MAX_BUILD_NOTE_LENGTH = 300;
export const SIGNED_URL_EXPIRES_SECONDS = 30 * 60; // 30 minutes
export const THROTTLED_CLEANUP_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
export const EXPIRED_REVIEW_NOTE =
  'Photo expired after 5 days before review. Please upload a fresh build photo.';

export const ALLOWED_SUBMISSION_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type V9SubmissionStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'changes_requested';

let lastThrottledCleanupAt = 0;

function sanitizePathSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!cleaned || cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    return fallback;
  }
  return cleaned;
}

function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === 'PGRST204' || code === '42703' || msg.includes('column') && msg.includes('does not exist');
}

function mapSubmissionRow(row: any) {
  const data = row?.data && typeof row.data === 'object' ? row.data : {};
  const photoPath: string | null = row?.photo_path ?? data.photoPath ?? null;
  const photoPurgedAt: string | null = row?.photo_purged_at ?? data.photoPurgedAt ?? null;
  const photoExpiresAt: string | null = row?.photo_expires_at ?? data.photoExpiresAt ?? null;
  const reviewNote: string = String(row?.review_note ?? data.reviewNote ?? data.feedback ?? '').trim();
  const projectSlug: string = String(row?.project_slug ?? data.projectSlug ?? row?.project_id ?? '').trim();
  const rawStatus = String(row?.status ?? data.status ?? 'pending').toLowerCase();
  const status: V9SubmissionStatus =
    rawStatus === 'approved' ||
    rawStatus === 'rejected' ||
    rawStatus === 'expired' ||
    rawStatus === 'changes_requested'
      ? (rawStatus as V9SubmissionStatus)
      : 'pending';

  return {
    id: String(row.id),
    userId: String(row.user_id ?? data.userId ?? ''),
    projectId: String(row.project_id ?? data.projectId ?? ''),
    projectSlug,
    projectTitle: String(data.projectTitle ?? projectSlug ?? 'Project Kit').trim(),
    studentName: String(data.studentName ?? data.userName ?? 'Student Maker').trim(),
    studentEmail: String(data.studentEmail ?? data.userEmail ?? '').trim(),
    buildNote: String(data.buildNote ?? data.description ?? '').trim(),
    photoPath,
    photoExpiresAt,
    photoPurgedAt,
    status,
    reviewNote,
    reviewedBy: row?.reviewed_by ?? data.reviewedBy ?? null,
    reviewedAt: row?.reviewed_at ?? data.reviewedAt ?? null,
    certificateId: row?.certificate_id ?? data.certificateId ?? null,
    submittedAt: String(data.submittedAt ?? row.created_at ?? new Date().toISOString()),
    createdAt: String(row.created_at ?? data.createdAt ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? data.updatedAt ?? new Date().toISOString()),
    rawData: data,
  };
}

function computeHoursRemaining(photoExpiresAt: string | null, photoPurgedAt: string | null, nowMs: number): number | null {
  if (!photoExpiresAt || photoPurgedAt) return null;
  const expMs = Date.parse(photoExpiresAt);
  if (!Number.isFinite(expMs)) return null;
  const diff = expMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(0, Math.round((diff / (60 * 60 * 1000)) * 10) / 10);
}

export function validateSubmissionImageInput(params: {
  fileBase64?: unknown;
  contentType?: unknown;
  buildNote?: unknown;
}):
  | { ok: true; buffer: Buffer; mimeType: string; ext: string; buildNote: string }
  | { ok: false; status: number; error: string } {
  const rawBase64 = typeof params.fileBase64 === 'string' ? params.fileBase64.trim() : '';
  if (!rawBase64) {
    return { ok: false, status: 400, error: 'A build photo is required.' };
  }

  let inferredMime = '';
  let base64Body = rawBase64;
  if (rawBase64.startsWith('data:')) {
    const commaIdx = rawBase64.indexOf(',');
    if (commaIdx === -1) {
      return { ok: false, status: 400, error: 'Malformed image data URL.' };
    }
    const header = rawBase64.slice(5, commaIdx);
    inferredMime = header.split(';')[0].trim().toLowerCase();
    base64Body = rawBase64.slice(commaIdx + 1).trim();
  }

  const rawMime = String(params.contentType || inferredMime || '')
    .trim()
    .toLowerCase()
    .split(';')[0]
    .trim();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = ALLOWED_SUBMISSION_MIME_TYPES[normalizedMime];
  if (!ext) {
    return {
      ok: false,
      status: 400,
      error: 'Only JPEG, PNG, or WebP build photos are allowed.',
    };
  }

  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes > MAX_SUBMISSION_IMAGE_BYTES + 2048) {
    return {
      ok: false,
      status: 413,
      error: 'Photo exceeds the 1.5 MB limit. Please compress or pick a smaller image.',
    };
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length <= 0) {
    return { ok: false, status: 400, error: 'Image file is empty.' };
  }
  if (buffer.length > MAX_SUBMISSION_IMAGE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Photo exceeds the 1.5 MB limit. Please compress or pick a smaller image.',
    };
  }

  const rawNote = typeof params.buildNote === 'string' ? params.buildNote.trim() : '';
  if (rawNote.length > MAX_BUILD_NOTE_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Build note must be ${MAX_BUILD_NOTE_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, buffer, mimeType: normalizedMime, ext, buildNote: rawNote };
}

export async function findProjectBySlug(supabase: any, slug: string): Promise<any | null> {
  const cleanSlug = String(slug || '').trim();
  if (!cleanSlug) return null;

  let { data: projectRow, error } = await supabase
    .from('projects')
    .select('*')
    .eq('slug', cleanSlug)
    .maybeSingle();
  if (error) throw error;
  if (projectRow) return projectRow;

  const alt = await supabase
    .from('projects')
    .select('*')
    .eq('id', cleanSlug)
    .maybeSingle();
  if (alt.error) throw alt.error;
  return alt.data || null;
}

/**
 * Strictly enforces Kit-Only Digital Lab entitlement.
 * Spare parts NEVER unlock a Digital Lab or build photo submissions.
 */
export async function checkUserLabEntitlement(params: {
  supabase: any;
  userId: string;
  projectSlug: string;
  projectRow?: any;
  isAdmin?: boolean;
}): Promise<boolean> {
  if (params.isAdmin) return true;
  if (!params.userId || !params.projectSlug) return false;

  const targetIdentifiers = new Set<string>();
  targetIdentifiers.add(params.projectSlug.trim().toLowerCase());
  if (params.projectRow?.id) targetIdentifiers.add(String(params.projectRow.id).trim().toLowerCase());
  if (params.projectRow?.slug) targetIdentifiers.add(String(params.projectRow.slug).trim().toLowerCase());
  const linkedProductId = params.projectRow?.data?.productId;
  if (linkedProductId) targetIdentifiers.add(String(linkedProductId).trim().toLowerCase());

  // 1. Check user_entitlements (row-level or user-doc map)
  const { data: entRows } = await params.supabase
    .from('user_entitlements')
    .select('*')
    .eq('user_id', params.userId);

  if (Array.isArray(entRows)) {
    for (const row of entRows) {
      if (row.status && String(row.status).toLowerCase() === 'revoked') continue;
      const d = row.data && typeof row.data === 'object' ? row.data : {};
      // Reject explicit spare part entitlements if ever recorded
      if (String(d.product_type || d.productType || '').toLowerCase() === 'part') continue;

      const rowProjId = String(row.project_id || d.projectId || '').trim().toLowerCase();
      const rowProjSlug = String(d.projectSlug || d.linkedProjectSlug || '').trim().toLowerCase();
      if ((rowProjId && targetIdentifiers.has(rowProjId)) || (rowProjSlug && targetIdentifiers.has(rowProjSlug))) {
        return true;
      }

      if (Array.isArray(d.projectIds)) {
        if (d.projectIds.some((id: unknown) => targetIdentifiers.has(String(id || '').trim().toLowerCase()))) {
          return true;
        }
      }
      if (d.projects && typeof d.projects === 'object') {
        for (const [k, v] of Object.entries(d.projects)) {
          if (targetIdentifiers.has(k.trim().toLowerCase()) && (v as any)?.granted === true) {
            return true;
          }
        }
      }
    }
  }

  // 2. Check verified/paid orders containing a KIT matching this project (never spare parts!)
  const { data: orderRows } = await params.supabase
    .from('orders')
    .select('id, user_id, payment_status, order_status, data')
    .eq('user_id', params.userId);

  if (Array.isArray(orderRows)) {
    for (const order of orderRows) {
      const ordData = order.data && typeof order.data === 'object' ? order.data : {};
      const orderStatus = String(order.order_status || ordData.orderStatus || '').toLowerCase();
      const paymentStatus = String(order.payment_status || ordData.paymentStatus || '').toLowerCase();
      if (orderStatus === 'cancelled') continue;
      if (paymentStatus !== 'paid' && paymentStatus !== 'verified') continue;

      const items = Array.isArray(ordData.items) ? ordData.items : [];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        // Strict kit-only check: pure spare parts NEVER unlock Digital Labs
        if (isOrderItemPureSparePart(item)) continue;

        const candidates = [
          item.project_slug,
          item.linkedProjectSlug,
          item.projectSlug,
          item.projectId,
          item.project_id,
          item.productId,
          item.productSlug,
        ]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter(Boolean);

        if (candidates.some((c) => targetIdentifiers.has(c))) {
          return true;
        }
      }
    }
  }

  return false;
}

async function upsertSubmissionRecord(supabase: any, isUpdate: boolean, id: string, fullPayload: Record<string, any>, fallbackPayload: Record<string, any>) {
  if (isUpdate) {
    const res = await supabase.from('submissions').update(fullPayload).eq('id', id);
    if (res.error && isMissingColumnError(res.error)) {
      const retry = await supabase.from('submissions').update(fallbackPayload).eq('id', id);
      if (retry.error) throw retry.error;
      return;
    }
    if (res.error) throw res.error;
    return;
  }

  const res = await supabase.from('submissions').insert(fullPayload);
  if (res.error && isMissingColumnError(res.error)) {
    const retry = await supabase.from('submissions').insert(fallbackPayload);
    if (retry.error) throw retry.error;
    return;
  }
  if (res.error) throw res.error;
}

export async function submitBuildPhoto(params: {
  supabase?: any;
  userId: string;
  userEmail: string;
  userName: string;
  isAdmin?: boolean;
  projectSlug: string;
  fileBase64?: unknown;
  contentType?: unknown;
  buildNote?: unknown;
  notifyAdminsFn?: (payload: any) => Promise<any>;
}) {
  const supabase = params.supabase || requireSupabaseAdmin();
  const cleanSlug = String(params.projectSlug || '').trim();
  if (!cleanSlug) {
    throw Object.assign(new Error('Project slug is required.'), { status: 400 });
  }

  const validated = validateSubmissionImageInput({
    fileBase64: params.fileBase64,
    contentType: params.contentType,
    buildNote: params.buildNote,
  });
  if (validated.ok === false) {
    throw Object.assign(new Error(validated.error), { status: validated.status });
  }

  const projectRow = await findProjectBySlug(supabase, cleanSlug);
  const resolvedSlug = String(projectRow?.slug || cleanSlug).trim();
  const resolvedProjectId = String(projectRow?.id || resolvedSlug).trim();
  const resolvedTitle = String(projectRow?.title || projectRow?.data?.title || resolvedSlug).trim();

  // Reject spare parts explicitly if somehow queried directly
  if (projectRow?.data?.product_type === 'part' || projectRow?.data?.productType === 'part') {
    throw Object.assign(
      new Error('Spare parts do not include Digital Lab access or build submissions.'),
      { status: 403 }
    );
  }

  const entitled = await checkUserLabEntitlement({
    supabase,
    userId: params.userId,
    projectSlug: resolvedSlug,
    projectRow,
    isAdmin: params.isAdmin,
  });
  if (!entitled) {
    throw Object.assign(
      new Error('You must own the physical Project Kit to submit a build photo for this Digital Lab.'),
      { status: 403 }
    );
  }

  // Check if user already has a submission for this project
  const { data: existingRows, error: exErr } = await supabase
    .from('submissions')
    .select('*')
    .eq('user_id', params.userId)
    .order('created_at', { ascending: false });
  if (exErr) throw exErr;

  const existing = (existingRows || [])
    .map(mapSubmissionRow)
    .find(
      (s: ReturnType<typeof mapSubmissionRow>) =>
        s.projectId === resolvedProjectId ||
        s.projectSlug.toLowerCase() === resolvedSlug.toLowerCase()
    );

  if (existing && existing.status === 'approved') {
    throw Object.assign(
      new Error('Your build for this project is already approved and certified.'),
      { status: 409 }
    );
  }

  // Delete old photo object when replacing a rejected/expired/pending submission
  if (existing?.photoPath) {
    try {
      await supabase.storage.from(STUDENT_UPLOADS_BUCKET).remove([existing.photoPath]);
    } catch {
      // Non-fatal cleanup
    }
  }

  const safeUserSeg = sanitizePathSegment(params.userId, 'student');
  const safeSlugSeg = sanitizePathSegment(resolvedSlug, 'kit');
  const objectPath = `${safeUserSeg}/submissions/${safeSlugSeg}-${Date.now()}.${validated.ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(STUDENT_UPLOADS_BUCKET)
    .upload(objectPath, validated.buffer, {
      contentType: validated.mimeType,
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadErr) {
    throw Object.assign(new Error(`Unable to store build photo: ${uploadErr.message}`), {
      status: 500,
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const photoExpiresAt = new Date(nowMs + SUBMISSION_PHOTO_TTL_MS).toISOString();
  const submissionId = existing?.id || crypto.randomUUID();

  const dataPayload = {
    ...(existing?.rawData || {}),
    studentName: String(params.userName || 'Student Maker').trim(),
    studentEmail: String(params.userEmail || '').trim().toLowerCase(),
    projectTitle: resolvedTitle,
    projectSlug: resolvedSlug,
    buildNote: validated.buildNote,
    submittedAt: nowIso,
    photoPath: objectPath,
    photoExpiresAt,
    photoPurgedAt: null,
    reviewNote: '',
    feedback: '',
    reviewedBy: null,
    reviewedAt: null,
  };

  const fullRowPayload = {
    ...(existing ? {} : { id: submissionId, user_id: params.userId, project_id: resolvedProjectId, created_at: nowIso }),
    project_slug: resolvedSlug,
    status: 'pending',
    photo_path: objectPath,
    photo_expires_at: photoExpiresAt,
    photo_purged_at: null,
    review_note: '',
    reviewed_by: null,
    reviewed_at: null,
    data: dataPayload,
    updated_at: nowIso,
  };

  const fallbackRowPayload = {
    ...(existing ? {} : { id: submissionId, user_id: params.userId, project_id: resolvedProjectId, created_at: nowIso }),
    status: 'pending',
    data: dataPayload,
    updated_at: nowIso,
  };

  await upsertSubmissionRecord(supabase, Boolean(existing), submissionId, fullRowPayload, fallbackRowPayload);

  const notifier = params.notifyAdminsFn || notifyAdmins;
  void Promise.resolve(
    notifier({
      type: 'lab',
      title: `New Project Submission · ${resolvedTitle}`,
      body: `${dataPayload.studentName} submitted a build photo for review (auto-expires in 5 days).`,
      actionUrl: '/admin/submissions',
      metadata: {
        submissionId,
        projectSlug: resolvedSlug,
        projectTitle: resolvedTitle,
      },
    })
  ).catch(() => {});

  return {
    id: submissionId,
    projectId: resolvedProjectId,
    projectSlug: resolvedSlug,
    projectTitle: resolvedTitle,
    status: 'pending' as const,
    buildNote: validated.buildNote,
    photoExpiresAt,
    hoursRemaining: 120,
    submittedAt: nowIso,
    reviewNote: '',
  };
}

export async function cleanupExpiredSubmissionPhotos(
  supabaseOverride?: any,
  nowMs: number = Date.now()
): Promise<{ checked: number; purgedFiles: number; expiredSubmissions: number }> {
  const supabase = supabaseOverride || requireSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from('submissions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;

  const expiredItems = (rows || [])
    .map(mapSubmissionRow)
    .filter((s: ReturnType<typeof mapSubmissionRow>) => {
      if (!s.photoPath || s.photoPurgedAt || !s.photoExpiresAt) return false;
      const expMs = Date.parse(s.photoExpiresAt);
      return Number.isFinite(expMs) && expMs < nowMs;
    });

  if (expiredItems.length === 0) {
    return { checked: (rows || []).length, purgedFiles: 0, expiredSubmissions: 0 };
  }

  const pathsToRemove = expiredItems.map((item: ReturnType<typeof mapSubmissionRow>) => item.photoPath!).filter(Boolean);
  let purgedFiles = 0;
  if (pathsToRemove.length > 0) {
    const { error: rmErr } = await supabase.storage
      .from(STUDENT_UPLOADS_BUCKET)
      .remove(pathsToRemove);
    if (!rmErr) {
      purgedFiles = pathsToRemove.length;
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  let expiredSubmissions = 0;

  for (const item of expiredItems) {
    const becomesExpired = item.status === 'pending';
    const nextStatus = becomesExpired ? 'expired' : item.status;
    const nextReviewNote = becomesExpired ? EXPIRED_REVIEW_NOTE : item.reviewNote;
    if (becomesExpired) expiredSubmissions += 1;

    const nextData = {
      ...item.rawData,
      photoPath: null,
      photoPurgedAt: nowIso,
      status: nextStatus,
      reviewNote: nextReviewNote,
      feedback: nextReviewNote,
    };

    await upsertSubmissionRecord(
      supabase,
      true,
      item.id,
      {
        photo_path: null,
        photo_purged_at: nowIso,
        status: nextStatus,
        review_note: nextReviewNote,
        data: nextData,
        updated_at: nowIso,
      },
      {
        status: nextStatus,
        data: nextData,
        updated_at: nowIso,
      }
    );
  }

  return { checked: (rows || []).length, purgedFiles, expiredSubmissions };
}

export function maybeRunThrottledCleanup(supabaseOverride?: any): void {
  const now = Date.now();
  if (now - lastThrottledCleanupAt < THROTTLED_CLEANUP_INTERVAL_MS) return;
  lastThrottledCleanupAt = now;
  void cleanupExpiredSubmissionPhotos(supabaseOverride).catch((err) => {
    console.warn('[submissions] Throttled cleanup warning:', err?.message || err);
  });
}

export async function listAdminSubmissions(params: {
  supabase?: any;
  status?: string;
  nowMs?: number;
}) {
  const supabase = params.supabase || requireSupabaseAdmin();
  const nowMs = params.nowMs ?? Date.now();

  if (!params.supabase) {
    maybeRunThrottledCleanup(supabase);
  }

  const filterStatus = String(params.status || 'all').trim().toLowerCase();
  const { data: rows, error } = await supabase
    .from('submissions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;

  const mapped = (rows || []).map(mapSubmissionRow);
  const filtered =
    filterStatus && filterStatus !== 'all'
      ? mapped.filter((s: ReturnType<typeof mapSubmissionRow>) => s.status === filterStatus)
      : mapped;

  // Best-effort profile & project/product title resolution so cards never show blank/generic labels
  const profileMap = new Map<string, { name: string; email: string }>();
  const projectTitleMap = new Map<string, string>();
  const missingProfileIds = Array.from(
    new Set(
      filtered
        .filter((s: ReturnType<typeof mapSubmissionRow>) => !s.studentEmail || !s.studentName || s.studentName === 'Student Maker')
        .map((s: ReturnType<typeof mapSubmissionRow>) => s.userId)
        .filter(Boolean)
    )
  );
  if (missingProfileIds.length > 0) {
    try {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .limit(500);
      if (Array.isArray(profiles)) {
        for (const p of profiles) {
          if (p?.id) {
            profileMap.set(String(p.id), {
              name: String(p.full_name || p.name || '').trim(),
              email: String(p.email || '').trim(),
            });
          }
        }
      }
    } catch {
      // Optional table lookup — never break queue
    }
    try {
      const { data: users } = await supabase
        .from('users')
        .select('id, email, data')
        .limit(500);
      if (Array.isArray(users)) {
        for (const u of users) {
          if (!u?.id) continue;
          const uid = String(u.id);
          const prev = profileMap.get(uid);
          if (!prev || (!prev.email && !prev.name)) {
            profileMap.set(uid, {
              name: prev?.name || String(u.data?.name || u.data?.fullName || u.data?.displayName || '').trim(),
              email: prev?.email || String(u.email || u.data?.email || '').trim(),
            });
          }
        }
      }
    } catch {
      // Optional table lookup
    }
  }

  try {
    const [projRes, prodRes] = await Promise.all([
      supabase.from('projects').select('id, slug, title').limit(500),
      supabase.from('products').select('id, slug, name').limit(500),
    ]);
    if (Array.isArray(projRes?.data)) {
      for (const p of projRes.data) {
        if (p?.title) {
          if (p.id) projectTitleMap.set(String(p.id).toLowerCase(), String(p.title).trim());
          if (p.slug) projectTitleMap.set(String(p.slug).toLowerCase(), String(p.title).trim());
        }
      }
    }
    if (Array.isArray(prodRes?.data)) {
      for (const p of prodRes.data) {
        if (p?.name) {
          if (p.id && !projectTitleMap.has(String(p.id).toLowerCase())) {
            projectTitleMap.set(String(p.id).toLowerCase(), String(p.name).trim());
          }
          if (p.slug && !projectTitleMap.has(String(p.slug).toLowerCase())) {
            projectTitleMap.set(String(p.slug).toLowerCase(), String(p.name).trim());
          }
        }
      }
    }
  } catch {
    // Non-fatal fallback
  }

  const results = await Promise.all(
    filtered.map(async (s: ReturnType<typeof mapSubmissionRow>) => {
      const hoursRemaining = computeHoursRemaining(s.photoExpiresAt, s.photoPurgedAt, nowMs);
      const isExpired =
        s.status === 'expired' ||
        Boolean(s.photoPurgedAt) ||
        !s.photoPath ||
        (hoursRemaining !== null && hoursRemaining <= 0);

      let photoSignedUrl: string | null = null;
      if (s.photoPath && !s.photoPurgedAt && (hoursRemaining === null || hoursRemaining > 0)) {
        try {
          const { data: signed, error: signErr } = await supabase.storage
            .from(STUDENT_UPLOADS_BUCKET)
            .createSignedUrl(s.photoPath, SIGNED_URL_EXPIRES_SECONDS);
          if (!signErr && signed?.signedUrl) {
            photoSignedUrl = signed.signedUrl;
          }
        } catch {
          photoSignedUrl = null;
        }
      }

      const profile = profileMap.get(s.userId);
      const resolvedStudentName =
        s.studentName && s.studentName !== 'Student Maker'
          ? s.studentName
          : profile?.name || s.studentName || 'Student Maker';
      const resolvedStudentEmail = s.studentEmail || profile?.email || '';
      const resolvedProjectTitle =
        projectTitleMap.get(s.projectSlug.toLowerCase()) ||
        projectTitleMap.get(s.projectId.toLowerCase()) ||
        s.projectTitle ||
        s.projectSlug ||
        'Project Kit';

      return {
        id: s.id,
        userId: s.userId,
        projectId: s.projectId,
        projectSlug: s.projectSlug,
        projectTitle: resolvedProjectTitle,
        studentName: resolvedStudentName,
        studentEmail: resolvedStudentEmail,
        buildNote: s.buildNote,
        status: s.status,
        reviewNote: s.reviewNote,
        reviewedBy: s.reviewedBy,
        reviewedAt: s.reviewedAt,
        certificateId: s.certificateId,
        submittedAt: s.submittedAt,
        photoExpiresAt: s.photoExpiresAt,
        photoPurgedAt: s.photoPurgedAt,
        hoursRemaining,
        photoUrl: photoSignedUrl,
        photoSignedUrl,
        photoExpired: !photoSignedUrl && isExpired,
        legacyPhotoUrls: Array.isArray(s.rawData?.photoUrls) ? s.rawData.photoUrls : [],
      };
    })
  );

  return results;
}

export async function reviewSubmission(params: {
  supabase?: any;
  submissionId: string;
  action: 'approve' | 'reject';
  note?: string;
  adminUserId: string;
  adminName?: string;
  notifyStudentFn?: (userId: string, payload: any) => Promise<any>;
}) {
  const supabase = params.supabase || requireSupabaseAdmin();
  const cleanId = String(params.submissionId || '').trim();
  if (!cleanId) {
    throw Object.assign(new Error('Submission ID is required.'), { status: 400 });
  }
  const action = params.action;
  if (action !== 'approve' && action !== 'reject') {
    throw Object.assign(new Error('Action must be "approve" or "reject".'), { status: 400 });
  }

  const trimmedNote = String(params.note || '').trim().slice(0, 500);
  if (action === 'reject' && !trimmedNote) {
    throw Object.assign(
      new Error('Please include a brief note explaining what to fix before rejecting.'),
      { status: 400 }
    );
  }

  const { data: row, error } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', cleanId)
    .maybeSingle();
  if (error) throw error;
  if (!row) {
    throw Object.assign(new Error('Submission not found.'), { status: 404 });
  }

  const submission = mapSubmissionRow(row);
  const nowIso = new Date().toISOString();
  const notifyStudent =
    params.notifyStudentFn ||
    ((userId: string, payload: any) => createNotification({ userId, ...payload }));

  if (action === 'approve') {
    // Idempotent approve: return existing certificate instead of duplicating rows
    if (submission.status === 'approved' && submission.certificateId) {
      const { data: existingCertRow } = await supabase
        .from('certificates')
        .select('*')
        .eq('id', submission.certificateId)
        .maybeSingle();
      if (existingCertRow) {
        return {
          submission: {
            id: submission.id,
            status: 'approved' as const,
            reviewNote: submission.reviewNote || 'Approved! Great hardware build.',
            reviewedAt: submission.reviewedAt || nowIso,
            certificateId: String(existingCertRow.id || submission.certificateId),
          },
          certificate: sanitizePublicCertificate(
            String(existingCertRow.id || submission.certificateId),
            {
              ...(existingCertRow.data || existingCertRow),
              status: existingCertRow.status || 'active',
            }
          ),
          alreadyApproved: true,
        };
      }
    }

    const projectRow = await findProjectBySlug(supabase, submission.projectSlug || submission.projectId);
    const certConfig = await loadCertificateConfig(supabase);
    const skills = Array.isArray(projectRow?.data?.skills) && projectRow.data.skills.length > 0
      ? projectRow.data.skills
      : ['Circuit Wiring & Pinout', 'Microcontroller Programming', 'Sensor Testing & Calibration', 'Hardware Build Verification'];

    const cert = await issueCertificateServer({
      supabaseOverride: supabase,
      issuedByUid: params.adminUserId,
      studentId: submission.userId,
      studentName: submission.studentName || 'Student Maker',
      studentEmail: submission.studentEmail,
      projectId: submission.projectId,
      projectSlug: submission.projectSlug,
      projectTitle: submission.projectTitle || projectRow?.title || 'STEM Hardware Kit',
      category: String(projectRow?.category || projectRow?.data?.category || 'STEM & Robotics'),
      projectDifficulty: String(projectRow?.difficulty || projectRow?.data?.difficulty || ''),
      projectDescription: String(projectRow?.data?.shortDescription || projectRow?.data?.description || ''),
      skills,
      instructorName: certConfig.signatory1.name || params.adminName || DEFAULT_CERTIFICATE_CONFIG.signatory1.name,
      organizationName: certConfig.issuerName,
      submissionId: submission.id,
    });

    const nextData = {
      ...submission.rawData,
      status: 'approved',
      reviewNote: trimmedNote || 'Approved! Great hardware build.',
      feedback: trimmedNote || 'Approved! Great hardware build.',
      reviewedBy: params.adminUserId,
      reviewedAt: nowIso,
      approvedAt: nowIso,
      approvedBy: params.adminName || 'CraftoLearn Review Board',
      certificateId: cert.certificateId,
    };

    await upsertSubmissionRecord(
      supabase,
      true,
      submission.id,
      {
        status: 'approved',
        review_note: nextData.reviewNote,
        reviewed_by: params.adminUserId,
        reviewed_at: nowIso,
        certificate_id: cert.certificateId,
        data: nextData,
        updated_at: nowIso,
      },
      {
        status: 'approved',
        data: nextData,
        updated_at: nowIso,
      }
    );

    void Promise.resolve(
      notifyStudent(submission.userId, {
        type: 'lab',
        title: 'Certificate Issued! 🎉',
        body: `Your build for ${submission.projectTitle} is approved! View & share certificate ${cert.certificateId}.`,
        actionUrl: `/certificate/${cert.certificateId}`,
        metadata: {
          certificateId: cert.certificateId,
          projectSlug: submission.projectSlug,
          submissionId: submission.id,
        },
      })
    ).catch(() => {});

    return {
      submission: {
        id: submission.id,
        status: 'approved' as const,
        reviewNote: nextData.reviewNote,
        reviewedAt: nowIso,
        certificateId: cert.certificateId,
      },
      certificate: sanitizePublicCertificate(cert.certificateId, cert),
    };
  }

  // Reject path
  const nextData = {
    ...submission.rawData,
    status: 'rejected',
    reviewNote: trimmedNote,
    feedback: trimmedNote,
    reviewedBy: params.adminUserId,
    reviewedAt: nowIso,
  };

  await upsertSubmissionRecord(
    supabase,
    true,
    submission.id,
    {
      status: 'rejected',
      review_note: trimmedNote,
      reviewed_by: params.adminUserId,
      reviewed_at: nowIso,
      data: nextData,
      updated_at: nowIso,
    },
    {
      status: 'rejected',
      data: nextData,
      updated_at: nowIso,
    }
  );

  void Promise.resolve(
    notifyStudent(submission.userId, {
      type: 'lab',
      title: 'Submission Needs Update',
      body: `Mentor note for ${submission.projectTitle}: ${trimmedNote}`,
      actionUrl: `/learn/${submission.projectSlug}?step=5`,
      metadata: {
        projectSlug: submission.projectSlug,
        submissionId: submission.id,
      },
    })
  ).catch(() => {});

  return {
    submission: {
      id: submission.id,
      status: 'rejected' as const,
      reviewNote: trimmedNote,
      reviewedAt: nowIso,
      certificateId: submission.certificateId,
    },
    certificate: null,
  };
}

export async function getStudentLearnPayload(params: {
  supabase?: any;
  userId: string;
  projectSlug: string;
  isAdmin?: boolean;
}) {
  const supabase = params.supabase || requireSupabaseAdmin();
  const projectRow = await findProjectBySlug(supabase, params.projectSlug);
  if (!projectRow) {
    throw Object.assign(new Error('Project Digital Lab not found.'), { status: 404 });
  }

  const resolvedSlug = String(projectRow.slug || params.projectSlug).trim();
  const entitled = await checkUserLabEntitlement({
    supabase,
    userId: params.userId,
    projectSlug: resolvedSlug,
    projectRow,
    isAdmin: params.isAdmin,
  });

  const data = projectRow.data && typeof projectRow.data === 'object' ? projectRow.data : {};
  const guideSteps: GuideStep[] = normalizeGuideSteps({
    ...data,
    title: projectRow.title || data.title,
    difficulty: projectRow.difficulty || data.difficulty,
    coverImage: data.coverImage || data.thumbnail || '',
    estimatedBuildTime: data.estimatedBuildTime || data.estimatedTime || '',
  });
  const curriculumSteps: CurriculumStep[] = resolveProjectCurriculumSteps({
    ...data,
    title: projectRow.title || data.title,
  });

  let submissionPayload: Record<string, any> | null = null;
  let certificatePayload: Record<string, any> | null = null;

  if (entitled) {
    const { data: subRows } = await supabase
      .from('submissions')
      .select('*')
      .eq('user_id', params.userId)
      .order('created_at', { ascending: false });

    const matchedSub = (subRows || [])
      .map(mapSubmissionRow)
      .find(
        (s: ReturnType<typeof mapSubmissionRow>) =>
          s.projectId === projectRow.id || s.projectSlug.toLowerCase() === resolvedSlug.toLowerCase()
      );

    if (matchedSub) {
      const hoursRemaining = computeHoursRemaining(
        matchedSub.photoExpiresAt,
        matchedSub.photoPurgedAt,
        Date.now()
      );
      let photoSignedUrl: string | null = null;
      if (matchedSub.photoPath && !matchedSub.photoPurgedAt && (hoursRemaining === null || hoursRemaining > 0)) {
        try {
          const { data: signed } = await supabase.storage
            .from(STUDENT_UPLOADS_BUCKET)
            .createSignedUrl(matchedSub.photoPath, SIGNED_URL_EXPIRES_SECONDS);
          photoSignedUrl = signed?.signedUrl || null;
        } catch {
          photoSignedUrl = null;
        }
      }
      submissionPayload = {
        id: matchedSub.id,
        status: matchedSub.status,
        buildNote: matchedSub.buildNote,
        reviewNote: matchedSub.reviewNote,
        submittedAt: matchedSub.submittedAt,
        photoExpiresAt: matchedSub.photoExpiresAt,
        photoPurgedAt: matchedSub.photoPurgedAt,
        hoursRemaining,
        photoUrl: photoSignedUrl,
        photoSignedUrl,
        photoExpired: !photoSignedUrl && (matchedSub.status === 'expired' || Boolean(matchedSub.photoPurgedAt) || !matchedSub.photoPath),
        certificateId: matchedSub.certificateId,
      };
    }

    const { data: certRows } = await supabase
      .from('certificates')
      .select('id, certificate_id, status, data')
      .eq('user_id', params.userId)
      .order('created_at', { ascending: false });

    const matchedCert = (certRows || []).find((c: any) => {
      const cd = c.data && typeof c.data === 'object' ? c.data : {};
      return (
        c.project_id === projectRow.id ||
        String(cd.projectSlug || '').toLowerCase() === resolvedSlug.toLowerCase()
      );
    });
    if (matchedCert) {
      certificatePayload = sanitizePublicCertificate(matchedCert.id, {
        ...(matchedCert.data || {}),
        status: matchedCert.status,
      });
    }
  }

  return {
    project: {
      id: projectRow.id,
      slug: resolvedSlug,
      title: String(projectRow.title || data.title || resolvedSlug),
      category: String(projectRow.category || data.category || ''),
      difficulty: String(projectRow.difficulty || data.difficulty || ''),
      coverImage: String(data.coverImage || data.thumbnail || ''),
      estimatedBuildTime: String(data.estimatedBuildTime || data.estimatedTime || ''),
    },
    isUnlocked: entitled,
    guideSteps: entitled ? guideSteps : guideSteps.slice(0, 1),
    curriculumSteps: entitled ? curriculumSteps : curriculumSteps.slice(0, 1),
    totalSteps: guideSteps.length,
    submission: submissionPayload,
    certificate: certificatePayload,
  };
}
