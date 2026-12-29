import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  getSupabasePublicKey,
  getSupabaseServerKey,
  getSupabaseUrl,
  isValidSupabaseUrl,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from './supabaseAdmin.js';
import {
  checkDuplicateSignupEmail,
  normalizeOtpEmail,
  verifyEmailOtp,
} from './emailOtp.js';
import { isValidEmailAddress } from './mailer.js';

/**
 * Creates a fresh ephemeral non-persisting Supabase client so auth operations
 * (signInWithPassword, signUp, refreshSession) never mutate the shared admin singleton.
 */
export function createEphemeralAuthClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const key = getSupabasePublicKey() || getSupabaseServerKey();
  if (!isValidSupabaseUrl(url) || !key) {
    throw new SupabaseConfigError(
      'Supabase Auth is not configured on the server. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_SECRET_KEY).'
    );
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function syncUserProfileRows(
  supabase: any,
  params: {
    userId: string;
    email: string;
    name: string;
    phone?: string;
    role?: 'student' | 'educator' | 'admin';
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const role = params.role || 'student';
  const cleanPhone = String(params.phone || '').trim();
  await Promise.all([
    supabase.from('users').upsert({
      id: params.userId,
      email: params.email,
      name: params.name,
      role,
      data: {
        uid: params.userId,
        email: params.email,
        name: params.name,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        role,
        emailVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    }),
    supabase.from('profiles').upsert({
      id: params.userId,
      email: params.email,
      full_name: params.name,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      role,
      updated_at: nowIso,
    }),
  ]);
}

export function formatAuthUserSummary(user: any, profile?: Record<string, any> | null) {
  const meta = user?.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};
  return {
    id: String(user?.id || ''),
    email: String(user?.email || profile?.email || ''),
    name: String(profile?.full_name || profile?.name || meta.full_name || meta.name || ''),
    phone: String(profile?.phone || meta.phone || ''),
    role: String(profile?.role || 'student'),
    created_at: user?.created_at || profile?.created_at || null,
  };
}

export interface CompleteVerifiedSignupResult {
  ok: boolean;
  status: number;
  error?: string;
  data?: {
    access_token: string;
    refresh_token: string;
    expires_at: number | null;
    user: ReturnType<typeof formatAuthUserSummary>;
  };
}

/**
 * Validates signup inputs BEFORE verifying/consuming the OTP so a weak password
 * or invalid name never burns a valid 6-digit verification code.
 * Signs in the newly created user via a fresh ephemeral client (never mutating supabaseAdmin).
 */
export async function completeVerifiedSignup(params: {
  name: unknown;
  email: unknown;
  password: unknown;
  phone?: unknown;
  code: unknown;
  purpose?: 'signup' | 'verify_email';
  supabaseOverride?: any;
  createAuthClientFn?: () => any;
  otpSecretOverride?: string;
  nowMs?: number;
}): Promise<CompleteVerifiedSignupResult> {
  const name = String(params.name || '').trim();
  const email = normalizeOtpEmail(params.email);
  const password = String(params.password ?? '');
  const phone = String(params.phone || '').trim().slice(0, 24);
  const code = String(params.code || '').trim();

  // 1. Validate inputs UPFRONT before touching/consuming OTP
  if (!name || name.length < 2 || name.length > 100) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid full name (at least 2 characters).',
    };
  }
  if (!isValidEmailAddress(email)) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid email address.',
    };
  }
  if (password.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'Password must be at least 6 characters long.',
    };
  }
  if (!/^\d{6}$/.test(code)) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid 6-digit verification code.',
    };
  }

  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  // 2. Check duplicate account BEFORE consuming OTP
  const exists = await checkDuplicateSignupEmail(supabase, email);
  if (exists) {
    return {
      ok: false,
      status: 409,
      error: 'An account with this email already exists. Please sign in.',
    };
  }

  // 3. Verify and atomically consume the 6-digit OTP
  const otpCheck = await verifyEmailOtp({
    supabaseOverride: supabase,
    email,
    purpose: params.purpose || 'signup',
    code,
    consume: true,
    secretOverride: params.otpSecretOverride,
    nowMs: params.nowMs,
  });

  if (!otpCheck.ok) {
    return {
      ok: false,
      status: otpCheck.status,
      error: otpCheck.error || 'Invalid or expired verification code.',
    };
  }

  // 4. Create confirmed Supabase Auth user via service_role admin API
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: name,
      name,
      ...(phone ? { phone } : {}),
    },
  });

  if (createErr || !created?.user) {
    const msg = String(createErr?.message || 'Unable to create account.');
    if (/already.*(registered|exists)|duplicate/i.test(msg)) {
      return {
        ok: false,
        status: 409,
        error: 'An account with this email already exists. Please sign in.',
      };
    }
    return {
      ok: false,
      status: 400,
      error: msg,
    };
  }

  // 5. Sync public.users and public.profiles rows consistently
  try {
    await syncUserProfileRows(supabase, {
      userId: created.user.id,
      email,
      name,
      phone,
      role: 'student',
    });
  } catch (dbErr: any) {
    console.error('[Verified Signup] Failed to sync profile rows:', dbErr?.message || dbErr);
  }

  // 6. Sign in using a FRESH ephemeral client (NEVER supabaseAdmin!)
  const authClientFactory = params.createAuthClientFn || createEphemeralAuthClient;
  const authClient = authClientFactory();
  const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (signInErr || !signInData?.session || !signInData?.user) {
    return {
      ok: false,
      status: 500,
      error: signInErr?.message || 'Account created, but automatic sign-in failed. Please sign in manually.',
    };
  }

  return {
    ok: true,
    status: 201,
    data: {
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      expires_at: signInData.session.expires_at ?? null,
      user: formatAuthUserSummary(signInData.user, {
        full_name: name,
        phone,
        role: 'student',
        email,
      }),
    },
  };
}
