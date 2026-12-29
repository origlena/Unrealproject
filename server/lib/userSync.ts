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
