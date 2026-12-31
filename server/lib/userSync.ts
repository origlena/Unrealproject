import { getSupabaseAdmin } from './supabaseAdmin.js';

export type AuthProviderType =
  | 'email_otp'
  | 'email_link'
  | 'email_password'
  | 'whatsapp_otp';

export type UnifiedUserRole = 'customer' | 'educator' | 'admin';

export const ALLOWED_UNIFIED_ROLES = new Set<UnifiedUserRole>([
  'customer',
  'educator',
  'admin',
]);

export const SUSPENDED_ACCOUNT_MESSAGE =
  'Your account has been suspended. Contact craftolearn@gmail.com for help.';

export function normalizeIndianPhoneE164(raw: unknown): string | null {
  const digitsOnly = String(raw || '').replace(/\D+/g, '');
  if (!digitsOnly) return null;

  let localTen = '';
  if (digitsOnly.length === 10) {
    localTen = digitsOnly;
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    localTen = digitsOnly.slice(1);
  } else if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    localTen = digitsOnly.slice(2);
  } else {
    return null;
  }

  if (!/^[6-9]\d{9}$/.test(localTen)) return null;
  return `+91${localTen}`;
}

export function normalizeIndianPhoneDigits(raw: unknown): string | null {
  const e164 = normalizeIndianPhoneE164(raw);
  return e164 ? e164.slice(1) : null;
}

export function normalizeStoredPhone(raw: unknown): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const indian = normalizeIndianPhoneE164(trimmed);
  if (indian) return indian;
  // Preserve valid non-Indian E.164 values if already stored
  const digits = trimmed.replace(/\D+/g, '');
  if (trimmed.startsWith('+') && digits.length >= 7 && digits.length <= 15) {
    return `+${digits}`;
  }
  return trimmed.slice(0, 24);
}

/**
 * public.users.role CHECK constraint only allows ('customer', 'educator', 'admin').
 * Always normalize 'student' or unknown values to 'customer'.
 */
export function normalizeUserRole(raw: unknown): UnifiedUserRole {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'admin') return 'admin';
  if (cleaned === 'educator') return 'educator';
  return 'customer';
}

export function isValidUnifiedRole(raw: unknown): raw is UnifiedUserRole {
  return ALLOWED_UNIFIED_ROLES.has(String(raw || '').trim().toLowerCase() as UnifiedUserRole);
}

export function isAuthProviderType(raw: unknown): raw is AuthProviderType {
  const cleaned = String(raw || '').trim().toLowerCase();
  return (
    cleaned === 'email_otp' ||
    cleaned === 'email_link' ||
    cleaned === 'email_password' ||
    cleaned === 'whatsapp_otp'
  );
}

export function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && msg.includes('does not exist')) ||
    msg.includes('could not find the')
  );
}

export async function isUserBlockedInDb(
  supabaseOverride: any,
  userId: string
): Promise<boolean> {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return false;
  const supabase = supabaseOverride || getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const res = await supabase
      .from('users')
      .select('id, is_blocked, data')
      .eq('id', cleanId)
      .maybeSingle();

    if (res.error) {
      if (isMissingColumnError(res.error)) {
        const fallback = await supabase
          .from('users')
          .select('id, data')
          .eq('id', cleanId)
          .maybeSingle();
        if (fallback.error || !fallback.data) return false;
        return Boolean(fallback.data?.data?.isBlocked === true);
      }
      return false;
    }

    if (!res.data) return false;
    return res.data.is_blocked === true || res.data?.data?.isBlocked === true;
  } catch {
    return false;
  }
}

export interface UpsertUnifiedUserParams {
  supabaseOverride?: any;
  id: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  authProvider: AuthProviderType;
  role?: UnifiedUserRole | 'student';
  preserveExistingRole?: boolean;
  preserveExistingProvider?: boolean;
  updateLastLogin?: boolean;
  emailVerified?: boolean;
  phoneVerified?: boolean;
}

export interface UpsertUnifiedUserResult {
  ok: boolean;
  role: UnifiedUserRole;
  isBlocked: boolean;
  authProvider: AuthProviderType;
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  name: string;
  error?: string;
}

export function isSyntheticWhatsappEmail(email: unknown): boolean {
  return /^wa_\d+@phone\.craftolearn\.local$/i.test(String(email || '').trim());
}

/**
 * Finds an existing public.users record matching a normalized Indian phone number.
 * Checks the indexed `phone` column first, with JSONB fallback for legacy/unmigrated rows.
 */
export async function findUserByPhone(
  supabase: any,
  phoneE164: string
): Promise<Record<string, any> | null> {
  const digits10 = phoneE164.replace(/\D+/g, '').slice(-10);
  const digits12 = `91${digits10}`;

  const primary = await supabase
    .from('users')
    .select('*')
    .in('phone', [phoneE164, digits12, digits10])
    .limit(1);

  if (!primary.error && Array.isArray(primary.data) && primary.data.length > 0) {
    return primary.data[0];
  }

  // Fallback for pre-migration rows where phone only lives in JSONB data
  const jsonFallback = await supabase
    .from('users')
    .select('*')
    .or(`data->>phone.eq.${phoneE164},data->>phone.eq.${digits12},data->>phone.eq.${digits10}`)
    .limit(1);

  if (!jsonFallback.error && Array.isArray(jsonFallback.data) && jsonFallback.data.length > 0) {
    return jsonFallback.data[0];
  }

  return null;
}

export function isUserPhoneVerifiedRow(row: Record<string, any> | null | undefined): boolean {
  if (!row) return false;
  return row.phone_verified === true || row?.data?.phoneVerified === true;
}

/**
 * Strictly looks up a public.users record where phone matches the normalized Indian E.164
 * number AND phone_verified is true. Unverified phones MUST NEVER match for login/hijack checks.
 */
export async function findVerifiedUserByPhone(
  supabase: any,
  phoneE164: string
): Promise<Record<string, any> | null> {
  const normalizedTarget = normalizeIndianPhoneE164(phoneE164);
  if (!normalizedTarget) return null;
  const digits10 = normalizedTarget.replace(/\D+/g, '').slice(-10);
  const digits12 = `91${digits10}`;

  const matchesVerifiedPhone = (row: Record<string, any>): boolean => {
    if (!isUserPhoneVerifiedRow(row)) return false;
    const stored = normalizeIndianPhoneE164(row.phone || row?.data?.phone);
    return stored === normalizedTarget;
  };

  try {
    const primary = await supabase
      .from('users')
      .select('*')
      .in('phone', [normalizedTarget, digits12, digits10])
      .eq('phone_verified', true)
      .limit(5);

    if (!primary.error && Array.isArray(primary.data)) {
      const hit = primary.data.find(matchesVerifiedPhone);
      if (hit) return hit;
    } else if (primary.error && isMissingColumnError(primary.error)) {
      // Pre-migration fallback: inspect column/JSONB phone and require data.phoneVerified === true
      const byPhone = await supabase
        .from('users')
        .select('*')
        .in('phone', [normalizedTarget, digits12, digits10])
        .limit(10);
      if (!byPhone.error && Array.isArray(byPhone.data)) {
        const hit = byPhone.data.find(matchesVerifiedPhone);
        if (hit) return hit;
      }
    }
  } catch {
    // Fall through to JSONB fallback
  }

  try {
    const jsonFallback = await supabase
      .from('users')
      .select('*')
      .or(
        `data->>phone.eq.${normalizedTarget},data->>phone.eq.${digits12},data->>phone.eq.${digits10}`
      )
      .limit(10);

    if (!jsonFallback.error && Array.isArray(jsonFallback.data)) {
      const hit = jsonFallback.data.find(matchesVerifiedPhone);
      if (hit) return hit;
    }
  } catch {
    // Non-fatal
  }

  return null;
}

/**
 * Unified account sync across all CraftoLearn auth entry points:
 * Email OTP, Email/Magic Link, Email+Password, and WhatsApp Phone OTP.
 *
 * Guarantees:
 * - Normalized lowercase email & E.164 Indian phone (+91XXXXXXXXXX)
 * - Role always respects public.users CHECK ('customer' | 'educator' | 'admin')
 * - Preserves existing admin/educator role and is_blocked flag unless explicitly overridden
 * - Mirrors safe attributes to JSONB `data` and `public.profiles`
 * - Falls back gracefully if new SQL columns have not been applied yet
 */
export async function upsertUnifiedUserRecord(
  params: UpsertUnifiedUserParams
): Promise<UpsertUnifiedUserResult> {
  const userId = String(params.id || '').trim();
  if (!userId) {
    return {
      ok: false,
      role: 'customer',
      isBlocked: false,
      authProvider: params.authProvider,
      email: null,
      phone: null,
      phoneVerified: false,
      name: '',
      error: 'User ID is required.',
    };
  }

  const supabase = params.supabaseOverride || getSupabaseAdmin();
  if (!supabase) {
    return {
      ok: false,
      role: normalizeUserRole(params.role),
      isBlocked: false,
      authProvider: params.authProvider,
      email: params.email ? String(params.email).trim().toLowerCase() : null,
      phone: normalizeStoredPhone(params.phone),
      phoneVerified: params.phoneVerified === true,
      name: String(params.name || '').trim(),
      error: 'Supabase admin client is not configured.',
    };
  }

  const nowIso = new Date().toISOString();
  let existing: Record<string, any> | null = null;

  try {
    const fetchRes = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (!fetchRes.error && fetchRes.data) {
      existing = fetchRes.data;
    }
  } catch {
    existing = null;
  }

  const existingData =
    existing?.data && typeof existing.data === 'object' ? { ...existing.data } : {};

  const existingRole = existing ? normalizeUserRole(existing.role || existingData.role) : null;
  const requestedRole = params.role !== undefined ? normalizeUserRole(params.role) : null;

  let resolvedRole: UnifiedUserRole = 'customer';
  if (requestedRole) {
    // Prevent login syncs from silently downgrading an existing admin or educator
    if (params.preserveExistingRole !== false && existingRole === 'admin' && requestedRole !== 'admin') {
      resolvedRole = 'admin';
    } else if (
      params.preserveExistingRole !== false &&
      existingRole === 'educator' &&
      requestedRole === 'customer'
    ) {
      resolvedRole = 'educator';
    } else {
      resolvedRole = requestedRole;
    }
  } else if (existingRole) {
    resolvedRole = existingRole;
  }

  const existingEmail = String(existing?.email || existingData.email || '').trim().toLowerCase();
  const inputEmail = String(params.email || '').trim().toLowerCase();
  const resolvedEmail =
    inputEmail && !isSyntheticWhatsappEmail(inputEmail)
      ? inputEmail
      : existingEmail && !isSyntheticWhatsappEmail(existingEmail)
      ? existingEmail
      : inputEmail || existingEmail || null;

  const resolvedPhone =
    normalizeStoredPhone(params.phone) ||
    normalizeStoredPhone(existing?.phone) ||
    normalizeStoredPhone(existingData.phone) ||
    null;

  const fallbackNameFromEmail =
    resolvedEmail && !isSyntheticWhatsappEmail(resolvedEmail)
      ? resolvedEmail.split('@')[0]
      : resolvedPhone
      ? `Learner ${resolvedPhone.slice(-4)}`
      : 'Learner';

  const resolvedName =
    String(params.name || '').trim() ||
    String(existing?.name || existingData.name || '').trim() ||
    fallbackNameFromEmail;

  const existingProviderRaw = existing?.auth_provider || existingData.authProvider;
  const resolvedProvider: AuthProviderType =
    params.preserveExistingProvider && isAuthProviderType(existingProviderRaw)
      ? existingProviderRaw
      : params.authProvider;

  const isBlocked =
    existing?.is_blocked === true || existingData.isBlocked === true;

  const lastLoginAt =
    params.updateLastLogin !== false
      ? nowIso
      : existing?.last_login_at || existingData.lastLoginAt || nowIso;

  const existingPhoneVerified = isUserPhoneVerifiedRow(existing);
  const resolvedPhoneVerified =
    params.phoneVerified !== undefined
      ? params.phoneVerified === true
      : existingPhoneVerified;

  const nextData: Record<string, any> = {
    ...existingData,
    uid: userId,
    email: resolvedEmail || '',
    name: resolvedName,
    ...(resolvedPhone ? { phone: resolvedPhone } : {}),
    phoneVerified: resolvedPhoneVerified,
    authProvider: resolvedProvider,
    role: resolvedRole,
    isBlocked,
    lastLoginAt,
    createdAt: existingData.createdAt || existing?.created_at || nowIso,
    updatedAt: nowIso,
    ...(params.emailVerified !== undefined ? { emailVerified: params.emailVerified } : {}),
  };

  try {
    const fullPayload = {
      id: userId,
      email: resolvedEmail,
      name: resolvedName,
      phone: resolvedPhone,
      phone_verified: resolvedPhoneVerified,
      auth_provider: resolvedProvider,
      role: resolvedRole,
      is_blocked: isBlocked,
      last_login_at: lastLoginAt,
      data: nextData,
      updated_at: nowIso,
    };

    const fullUpsert = await supabase.from('users').upsert(fullPayload);
    if (fullUpsert.error) {
      if (isMissingColumnError(fullUpsert.error)) {
        // Retry without phone_verified first (supports DBs with Section 31 v1 but not v2)
        const withoutPhoneVerified = {
          id: userId,
          email: resolvedEmail,
          name: resolvedName,
          phone: resolvedPhone,
          auth_provider: resolvedProvider,
          role: resolvedRole,
          is_blocked: isBlocked,
          last_login_at: lastLoginAt,
          data: nextData,
          updated_at: nowIso,
        };
        const retryV1 = await supabase.from('users').upsert(withoutPhoneVerified);
        if (retryV1.error) {
          if (isMissingColumnError(retryV1.error)) {
            const corePayload = {
              id: userId,
              email: resolvedEmail,
              name: resolvedName,
              role: resolvedRole,
              data: nextData,
              updated_at: nowIso,
            };
            const retryCore = await supabase.from('users').upsert(corePayload);
            if (retryCore.error) {
              throw retryCore.error;
            }
          } else {
            throw retryV1.error;
          }
        }
      } else {
        throw fullUpsert.error;
      }
    }

    // Mirror safe attributes to public.profiles (which accepts 'student', 'customer', 'educator', 'admin')
    const profileRole = resolvedRole === 'customer' ? 'student' : resolvedRole;
    const profilePayload: Record<string, any> = {
      id: userId,
      email: resolvedEmail,
      full_name: resolvedName,
      ...(resolvedPhone ? { phone: resolvedPhone } : {}),
      role: profileRole,
      updated_at: nowIso,
    };
    const profileRes = await supabase.from('profiles').upsert(profilePayload);
    if (profileRes.error && isMissingColumnError(profileRes.error)) {
      await supabase.from('profiles').upsert({
        id: userId,
        email: resolvedEmail,
        full_name: resolvedName,
        role: profileRole,
        updated_at: nowIso,
      });
    }

    return {
      ok: true,
      role: resolvedRole,
      isBlocked,
      authProvider: resolvedProvider,
      email: resolvedEmail,
      phone: resolvedPhone,
      phoneVerified: resolvedPhoneVerified,
      name: resolvedName,
    };
  } catch (err: any) {
    console.error('[userSync] Failed to upsert unified user record:', err?.message || err);
    return {
      ok: false,
      role: resolvedRole,
      isBlocked,
      authProvider: resolvedProvider,
      email: resolvedEmail,
      phone: resolvedPhone,
      phoneVerified: resolvedPhoneVerified,
      name: resolvedName,
      error: err?.message || 'Unable to synchronize user account.',
    };
  }
}

export const EDUCATION_LEVELS = [
  'Class 6-8',
  'Class 9-10',
  'Class 11-12',
  'College / Degree',
  'Maker / Hobbyist',
] as const;

export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const STEM_FOCUS_OPTIONS = [
  'IoT & ESP32',
  'Arduino',
  'Robotics',
  'Electronics',
  'Coding',
] as const;

export type StemFocusOption = (typeof STEM_FOCUS_OPTIONS)[number];

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isSyntheticUserName(name: unknown): boolean {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) return true;
  if (/^wa_/i.test(cleaned)) return true;
  if (/^(student|maker|whatsapp\s*user|learner)(\s+\d{3,6})?$/i.test(cleaned)) return true;
  if (/^\+?\d[\d\s()-]{5,}$/.test(cleaned)) return true;
  return false;
}

export interface ExtendedUserProfileSnapshot {
  id: string;
  email: string;
  contactEmail: string;
  name: string;
  fullName: string;
  phone: string;
  phoneVerified: boolean;
  role: string;
  authProvider: string;
  educationLevel: string;
  institution: string;
  stemFocus: string[];
  city: string;
  state: string;
  profileCompleted: boolean;
}

function normalizeStemFocusList(raw: unknown): string[] {
  let items: string[] = [];
  if (Array.isArray(raw)) {
    items = raw.map((v) => String(v ?? '').trim()).filter(Boolean);
  } else if (typeof raw === 'string' && raw.trim()) {
    items = raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  const allowedLower = new Map<string, string>(
    STEM_FOCUS_OPTIONS.map((opt) => [opt.toLowerCase(), opt])
  );
  const out: string[] = [];
  for (const item of items) {
    const matched = allowedLower.get(item.toLowerCase());
    if (matched && !out.includes(matched)) {
      out.push(matched);
    }
  }
  return out.slice(0, STEM_FOCUS_OPTIONS.length);
}

export function extractExtendedProfile(
  userRow: Record<string, any> | null | undefined,
  authUser?: Record<string, any> | null | undefined
): ExtendedUserProfileSnapshot {
  const rowData = userRow?.data && typeof userRow.data === 'object' ? userRow.data : {};
  const meta =
    authUser?.user_metadata && typeof authUser.user_metadata === 'object'
      ? authUser.user_metadata
      : {};

  const fullName = String(
    userRow?.name ||
      rowData.fullName ||
      rowData.name ||
      meta.full_name ||
      meta.name ||
      ''
  ).trim();

  const educationLevel = String(
    userRow?.education_level ||
      userRow?.class_level ||
      rowData.educationLevel ||
      rowData.gradeLevel ||
      meta.education_level ||
      meta.educationLevel ||
      ''
  ).trim();

  const institution = String(
    userRow?.institution ||
      rowData.institution ||
      rowData.school ||
      meta.institution ||
      ''
  ).trim();

  const stemFocusRaw =
    userRow?.stem_focus ?? rowData.stemFocus ?? meta.stem_focus ?? meta.stemFocus ?? [];
  const stemFocus = normalizeStemFocusList(stemFocusRaw);

  const city = String(userRow?.city || rowData.city || meta.city || '').trim();
  const state = String(userRow?.state || rowData.state || meta.state || '').trim();

  const rawEmail = String(
    userRow?.email || rowData.email || authUser?.email || ''
  )
    .trim()
    .toLowerCase();
  const contactEmail = String(
    userRow?.contact_email || rowData.contactEmail || meta.contact_email || ''
  )
    .trim()
    .toLowerCase();

  const phone = String(
    userRow?.phone || rowData.phone || meta.phone || authUser?.phone || ''
  ).trim();
  const phoneVerified =
    userRow?.phone_verified === true ||
    rowData.phoneVerified === true ||
    meta.phone_verified === true;

  const authProvider = String(
    userRow?.auth_provider || rowData.authProvider || meta.auth_provider || ''
  )
    .trim()
    .toLowerCase();

  const role = String(userRow?.role || rowData.role || 'customer').trim().toLowerCase();
  const explicitFlag =
    userRow?.profile_completed ?? rowData.profileCompleted ?? meta.profile_completed;

  const complete = isProfileComplete(userRow, authUser);

  return {
    id: String(userRow?.id || authUser?.id || ''),
    email: rawEmail,
    contactEmail:
      contactEmail || (rawEmail && !isSyntheticWhatsappEmail(rawEmail) ? rawEmail : ''),
    name: fullName,
    fullName,
    phone,
    phoneVerified,
    role,
    authProvider,
    educationLevel,
    institution,
    stemFocus,
    city,
    state,
    profileCompleted: typeof explicitFlag === 'boolean' ? explicitFlag && complete : complete,
  };
}

export function isProfileComplete(
  userRow: Record<string, any> | null | undefined,
  authUser?: Record<string, any> | null | undefined
): boolean {
  const rowData = userRow?.data && typeof userRow.data === 'object' ? userRow.data : {};
  const meta =
    authUser?.user_metadata && typeof authUser.user_metadata === 'object'
      ? authUser.user_metadata
      : {};

  const explicitFlag =
    userRow?.profile_completed ?? rowData.profileCompleted ?? meta.profile_completed;

  const rawName = String(
    userRow?.name ||
      rowData.fullName ||
      rowData.name ||
      meta.full_name ||
      meta.name ||
      ''
  ).trim();

  if (explicitFlag === false) return false;

  const rawEmail = String(userRow?.email || rowData.email || authUser?.email || '')
    .trim()
    .toLowerCase();
  const authProvider = String(
    userRow?.auth_provider || rowData.authProvider || meta.auth_provider || ''
  )
    .trim()
    .toLowerCase();

  const isWhatsappAccount =
    authProvider === 'whatsapp_otp' || isSyntheticWhatsappEmail(rawEmail);

  // Non-WhatsApp accounts (existing Email-linked accounts) stay complete unless explicitly marked false
  if (!isWhatsappAccount) {
    return true;
  }

  // WhatsApp accounts require a real name (not synthetic placeholder) AND education level
  if (isSyntheticUserName(rawName)) return false;

  const educationLevel = String(
    userRow?.education_level ||
      userRow?.class_level ||
      rowData.educationLevel ||
      rowData.gradeLevel ||
      meta.education_level ||
      meta.educationLevel ||
      ''
  ).trim();

  if (!educationLevel) return false;

  return true;
}

export interface CompleteUserProfileParams {
  supabaseOverride?: any;
  userId: string;
  authEmail?: string | null;
  authMetadata?: Record<string, any> | null;
  input: {
    fullName?: unknown;
    name?: unknown;
    educationLevel?: unknown;
    classLevel?: unknown;
    institution?: unknown;
    stemFocus?: unknown;
    city?: unknown;
    state?: unknown;
    contactEmail?: unknown;
    email?: unknown;
  };
}

export interface CompleteUserProfileResult {
  ok: boolean;
  status: number;
  error?: string;
  data?: {
    user: ExtendedUserProfileSnapshot & {
      needsProfileCompletion: boolean;
    };
  };
}

export async function completeUserProfile(
  params: CompleteUserProfileParams
): Promise<CompleteUserProfileResult> {
  const userId = String(params.userId || '').trim();
  if (!userId) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const supabase = params.supabaseOverride || getSupabaseAdmin();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: 'Database service is not configured right now.',
    };
  }

  if (await isUserBlockedInDb(supabase, userId)) {
    return { ok: false, status: 403, error: SUSPENDED_ACCOUNT_MESSAGE };
  }

  const rawFullName = String(params.input?.fullName ?? params.input?.name ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (rawFullName.length < 2 || rawFullName.length > 80) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter your full name (2 to 80 characters).',
    };
  }
  if (isSyntheticUserName(rawFullName)) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter your real full name to complete your profile.',
    };
  }

  const rawEdu = String(
    params.input?.educationLevel ?? params.input?.classLevel ?? ''
  ).trim();
  const matchedEdu = EDUCATION_LEVELS.find(
    (lvl) => lvl.toLowerCase() === rawEdu.toLowerCase()
  );
  if (!matchedEdu) {
    return {
      ok: false,
      status: 400,
      error: `Please choose a valid education level (${EDUCATION_LEVELS.join(', ')}).`,
    };
  }

  const institution = String(params.input?.institution ?? '').trim().slice(0, 120);
  const city = String(params.input?.city ?? '').trim().slice(0, 80);
  const state = String(params.input?.state ?? '').trim().slice(0, 80);
  const stemFocus = normalizeStemFocusList(params.input?.stemFocus);

  const rawContactEmail = String(
    params.input?.contactEmail ?? params.input?.email ?? ''
  )
    .trim()
    .toLowerCase();

  if (rawContactEmail && (rawContactEmail.length > 160 || !EMAIL_FORMAT_REGEX.test(rawContactEmail))) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid email address or leave it blank.',
    };
  }

  let existing: Record<string, any> | null = null;
  try {
    const fetchRes = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (!fetchRes.error && fetchRes.data) {
      existing = fetchRes.data;
    }
  } catch {
    existing = null;
  }

  const existingData =
    existing?.data && typeof existing.data === 'object' ? { ...existing.data } : {};
  const existingEmail = String(
    existing?.email || existingData.email || params.authEmail || ''
  )
    .trim()
    .toLowerCase();

  // Optional contact email: never hijack another account's email, never overwrite Auth login email
  if (rawContactEmail && rawContactEmail !== existingEmail && !isSyntheticWhatsappEmail(rawContactEmail)) {
    try {
      const { data: conflictRows, error: conflictErr } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', rawContactEmail)
        .limit(5);
      if (!conflictErr && Array.isArray(conflictRows)) {
        const otherOwner = conflictRows.find((r: any) => String(r.id) !== userId);
        if (otherOwner) {
          return {
            ok: false,
            status: 409,
            error:
              'This email address is already registered to another CraftoLearn account. Use a different email or leave it blank.',
          };
        }
      }
    } catch {
      // Non-fatal fallback; keep going if email column query is unavailable
    }

    try {
      const { data: jsonConflictRows } = await supabase
        .from('users')
        .select('id, data')
        .or(`data->>contactEmail.eq.${rawContactEmail},data->>email.eq.${rawContactEmail}`)
        .limit(5);
      if (Array.isArray(jsonConflictRows)) {
        const otherOwner = jsonConflictRows.find((r: any) => String(r.id) !== userId);
        if (otherOwner) {
          return {
            ok: false,
            status: 409,
            error:
              'This email address is already registered to another CraftoLearn account. Use a different email or leave it blank.',
          };
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  const nowIso = new Date().toISOString();
  const preservedRole = normalizeUserRole(existing?.role || existingData.role);
  const preservedProvider = isAuthProviderType(
    existing?.auth_provider || existingData.authProvider
  )
    ? (existing?.auth_provider || existingData.authProvider)
    : isSyntheticWhatsappEmail(existingEmail)
    ? 'whatsapp_otp'
    : 'email_password';
  const preservedPhone =
    normalizeStoredPhone(existing?.phone || existingData.phone || params.authMetadata?.phone) ||
    null;
  const preservedPhoneVerified = isUserPhoneVerifiedRow(existing);
  const effectiveContactEmail =
    rawContactEmail ||
    String(existingData.contactEmail || '').trim().toLowerCase() ||
    (existingEmail && !isSyntheticWhatsappEmail(existingEmail) ? existingEmail : '');

  const nextData: Record<string, any> = {
    ...existingData,
    uid: userId,
    name: rawFullName,
    fullName: rawFullName,
    email: existingEmail || '',
    ...(effectiveContactEmail ? { contactEmail: effectiveContactEmail } : {}),
    ...(preservedPhone ? { phone: preservedPhone } : {}),
    phoneVerified: preservedPhoneVerified,
    authProvider: preservedProvider,
    role: preservedRole,
    isBlocked: false,
    educationLevel: matchedEdu,
    gradeLevel: matchedEdu,
    institution,
    stemFocus,
    city,
    state,
    profileCompleted: true,
    updatedAt: nowIso,
  };

  try {
    const fullPayload: Record<string, any> = {
      id: userId,
      email: existingEmail || null,
      name: rawFullName,
      ...(preservedPhone ? { phone: preservedPhone } : {}),
      auth_provider: preservedProvider,
      role: preservedRole,
      education_level: matchedEdu,
      institution: institution || null,
      stem_focus: stemFocus,
      city: city || null,
      state: state || null,
      profile_completed: true,
      data: nextData,
      updated_at: nowIso,
    };

    const fullUpsert = await supabase.from('users').upsert(fullPayload);
    if (fullUpsert?.error) {
      if (isMissingColumnError(fullUpsert.error)) {
        // Fallback if new profile columns have not been migrated yet (JSONB + core columns)
        const fallbackPayload: Record<string, any> = {
          id: userId,
          email: existingEmail || null,
          name: rawFullName,
          role: preservedRole,
          data: nextData,
          updated_at: nowIso,
        };
        const retry = await supabase.from('users').upsert(fallbackPayload);
        if (retry?.error) {
          throw retry.error;
        }
      } else {
        throw fullUpsert.error;
      }
    }

    // Mirror safe fields to public.profiles (best-effort)
    const profileRole = preservedRole === 'customer' ? 'student' : preservedRole;
    try {
      const pRes = await supabase.from('profiles').upsert({
        id: userId,
        email: existingEmail || null,
        full_name: rawFullName,
        ...(preservedPhone ? { phone: preservedPhone } : {}),
        role: profileRole,
        updated_at: nowIso,
      });
      if (pRes?.error && isMissingColumnError(pRes.error)) {
        await supabase.from('profiles').upsert({
          id: userId,
          email: existingEmail || null,
          full_name: rawFullName,
          role: profileRole,
          updated_at: nowIso,
        });
      }
    } catch {
      // Non-fatal
    }

    // Sync metadata on auth.users WITHOUT touching login email or password
    try {
      if (typeof supabase.auth?.admin?.updateUserById === 'function') {
        const mergedMeta: Record<string, any> = {
          ...(params.authMetadata && typeof params.authMetadata === 'object'
            ? params.authMetadata
            : {}),
          name: rawFullName,
          full_name: rawFullName,
          education_level: matchedEdu,
          institution,
          stem_focus: stemFocus,
          city,
          state,
          ...(effectiveContactEmail ? { contact_email: effectiveContactEmail } : {}),
          profile_completed: true,
        };
        await supabase.auth.admin.updateUserById(userId, { user_metadata: mergedMeta });
      }
    } catch {
      // Non-fatal: DB row & JSONB already persisted
    }

    const snapshot = extractExtendedProfile(
      {
        id: userId,
        email: existingEmail,
        name: rawFullName,
        phone: preservedPhone,
        phone_verified: preservedPhoneVerified,
        role: preservedRole,
        auth_provider: preservedProvider,
        education_level: matchedEdu,
        institution,
        stem_focus: stemFocus,
        city,
        state,
        profile_completed: true,
        data: nextData,
      },
      {
        id: userId,
        email: existingEmail,
        user_metadata: {
          full_name: rawFullName,
          education_level: matchedEdu,
          institution,
          stem_focus: stemFocus,
          city,
          state,
          contact_email: effectiveContactEmail,
          profile_completed: true,
        },
      }
    );

    return {
      ok: true,
      status: 200,
      data: {
        user: {
          ...snapshot,
          profileCompleted: true,
          needsProfileCompletion: false,
        },
      },
    };
  } catch (err: any) {
    console.error('[userSync] Failed to complete user profile:', err?.message || err);
    return {
      ok: false,
      status: 500,
      error: err?.message || 'Unable to save your profile right now.',
    };
  }
}
