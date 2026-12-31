import crypto from 'node:crypto';
import { createEphemeralAuthClient, formatAuthUserSummary } from './authHelpers.js';
import { requireSupabaseAdmin } from './supabaseAdmin.js';
import {
  extractExtendedProfile,
  findVerifiedUserByPhone,
  isMissingColumnError,
  isProfileComplete,
  isUserBlockedInDb,
  normalizeIndianPhoneDigits,
  normalizeIndianPhoneE164,
  SUSPENDED_ACCOUNT_MESSAGE,
  upsertUnifiedUserRecord,
} from './userSync.js';

export type WhatsappOtpPurpose = 'login' | 'verify_phone';

export const WA_OTP_COOLDOWN_SECONDS = 60;
export const WA_OTP_EXPIRY_MINUTES = 10;
export const WA_OTP_MAX_PER_PHONE_HOUR = 4;
export const WA_OTP_MAX_PER_IP_HOUR = 15;
export const WA_OTP_MAX_ATTEMPTS = 5;
export const WA_WORKER_TIMEOUT_MS = 8000;

export function getWhatsappOtpSecret(override?: string): string {
  return String(
    override ||
      process.env.OTP_SECRET ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.WA_WORKER_SECRET ||
      ''
  ).trim();
}

export function hashWhatsappOtp(
  phoneE164: string,
  purpose: WhatsappOtpPurpose,
  code: string,
  secretOverride?: string
): string {
  const secret = getWhatsappOtpSecret(secretOverride);
  if (!secret) {
    throw new Error('OTP signing secret is not configured on the server.');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(`${phoneE164}:${purpose}:${code}`)
    .digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function generateSixDigitWhatsappOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function buildSyntheticWhatsappEmail(phoneDigits: string): string {
  const cleanDigits = phoneDigits.replace(/\D+/g, '');
  return `wa_${cleanDigits}@phone.craftolearn.local`;
}

export function normalizeWorkerBaseUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export interface SendWorkerResult {
  ok: boolean;
  status: number;
  error?: string;
}

export type WorkerSendFn = (phoneDigits: string, message: string) => Promise<SendWorkerResult>;

/**
 * Dispatches a WhatsApp OTP message to the self-hosted Baileys Node worker
 * via secret header with a strict 8-second timeout.
 */
export async function sendWhatsappOtpViaWorker(
  phoneDigits: string,
  message: string,
  options?: {
    workerUrl?: string;
    workerSecret?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  }
): Promise<SendWorkerResult> {
  const baseUrl = normalizeWorkerBaseUrl(options?.workerUrl ?? process.env.WA_WORKER_URL ?? '');
  const workerSecret = String(options?.workerSecret ?? process.env.WA_WORKER_SECRET ?? '').trim();

  if (!baseUrl || !workerSecret) {
    return {
      ok: false,
      status: 503,
      error: 'WhatsApp OTP login is currently unavailable. Please sign in with Email.',
    };
  }

  const fetchFn = options?.fetchImpl || fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options?.timeoutMs ?? WA_WORKER_TIMEOUT_MS);

  try {
    const response = await fetchFn(`${baseUrl}/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Worker-Secret': workerSecret,
      },
      body: JSON.stringify({
        phone: phoneDigits,
        message,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        if (body && typeof body.error === 'string') {
          detail = body.error.slice(0, 140);
        }
      } catch {
        // Ignore unreadable error bodies
      }
      console.error(`[WhatsApp OTP Worker] HTTP ${response.status}`, detail);
      return {
        ok: false,
        status: response.status === 429 ? 429 : response.status >= 500 ? 503 : 502,
        error:
          response.status === 429
            ? 'WhatsApp service is busy. Please wait a minute and try again.'
            : 'Unable to deliver WhatsApp OTP right now. Please try again or sign in with Email.',
      };
    }

    return { ok: true, status: 200 };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    console.error('[WhatsApp OTP Worker] Request error:', isTimeout ? 'timeout' : err?.message || err);
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      error: isTimeout
        ? 'WhatsApp OTP service timed out. Please try again in a moment or sign in with Email.'
        : 'WhatsApp OTP service is temporarily unreachable. Please sign in with Email.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface RequestWhatsappOtpResult {
  ok: boolean;
  status: number;
  error?: string;
  retryAfterSeconds?: number;
  data?: {
    phone: string;
    cooldownSeconds: number;
    expiresInMinutes: number;
  };
}

export async function requestWhatsappOtp(params: {
  phone: unknown;
  purpose?: WhatsappOtpPurpose;
  clientIp?: string | null;
  source?: 'web' | 'mobile';
  supabaseOverride?: any;
  secretOverride?: string;
  sendWorkerFn?: WorkerSendFn;
  nowMs?: number;
}): Promise<RequestWhatsappOtpResult> {
  const phoneE164 = normalizeIndianPhoneE164(params.phone);
  const phoneDigits = normalizeIndianPhoneDigits(params.phone);

  if (!phoneE164 || !phoneDigits) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid 10-digit Indian mobile number.',
    };
  }

  const purpose: WhatsappOtpPurpose = params.purpose === 'verify_phone' ? 'verify_phone' : 'login';
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const oneHourAgoIso = new Date(nowMs - 60 * 60 * 1000).toISOString();
  const expiresAtIso = new Date(nowMs + WA_OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();
  const cleanIp = String(params.clientIp || '').trim().slice(0, 64) || null;
  const source = params.source === 'mobile' ? 'mobile' : 'web';

  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  // Fail fast if worker is not configured when using the default live sender
  if (!params.sendWorkerFn) {
    const workerUrlOk = Boolean(normalizeWorkerBaseUrl(process.env.WA_WORKER_URL || ''));
    const workerSecretOk = Boolean(String(process.env.WA_WORKER_SECRET || '').trim());
    if (!workerUrlOk || !workerSecretOk) {
      return {
        ok: false,
        status: 503,
        error: 'WhatsApp OTP login is currently unavailable. Please sign in with Email.',
      };
    }
  }

  // Reject blocked verified accounts before consuming OTP quota (login purpose only;
  // do not inspect unverified phones so another user's unverified entry never leaks or blocks)
  if (purpose === 'login') {
    try {
      const existingByPhone = await findVerifiedUserByPhone(supabase, phoneE164);
      if (existingByPhone && (existingByPhone.is_blocked === true || existingByPhone?.data?.isBlocked === true)) {
        return {
          ok: false,
          status: 403,
          error: SUSPENDED_ACCOUNT_MESSAGE,
        };
      }
    } catch {
      // Non-fatal; verified again on login
    }
  }

  // Rate limit: 60s resend cooldown + max 4 OTPs/hour per phone
  const { data: recentPhoneRows, error: phoneLimitErr } = await supabase
    .from('whatsapp_otps')
    .select('id, created_at')
    .eq('phone', phoneE164)
    .gte('created_at', oneHourAgoIso)
    .order('created_at', { ascending: false })
    .limit(WA_OTP_MAX_PER_PHONE_HOUR + 2);

  if (phoneLimitErr) {
    console.error('[WhatsApp OTP] Rate limit lookup failed:', phoneLimitErr.message);
    return {
      ok: false,
      status: 500,
      error: 'Unable to prepare WhatsApp verification code. Please ensure database migrations are applied.',
    };
  }

  const phoneRows = Array.isArray(recentPhoneRows) ? recentPhoneRows : [];
  if (phoneRows.length > 0) {
    const latestMs = new Date(phoneRows[0].created_at).getTime();
    const elapsedSeconds = Math.floor((nowMs - latestMs) / 1000);
    if (elapsedSeconds < WA_OTP_COOLDOWN_SECONDS) {
      const retryAfterSeconds = Math.max(1, WA_OTP_COOLDOWN_SECONDS - elapsedSeconds);
      return {
        ok: false,
        status: 429,
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds}s before requesting another WhatsApp OTP.`,
      };
    }
  }

  if (phoneRows.length >= WA_OTP_MAX_PER_PHONE_HOUR) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: 600,
      error: 'Maximum WhatsApp OTP limit reached for this number. Please try again in an hour.',
    };
  }

  // Rate limit: max 15 OTPs/hour per IP
  if (cleanIp) {
    const { count: ipCount, error: ipErr } = await supabase
      .from('whatsapp_otps')
      .select('id', { count: 'exact', head: true })
      .eq('client_ip', cleanIp)
      .gte('created_at', oneHourAgoIso);

    if (!ipErr && (ipCount || 0) >= WA_OTP_MAX_PER_IP_HOUR) {
      return {
        ok: false,
        status: 429,
        retryAfterSeconds: 600,
        error: 'Too many OTP requests from this network. Please try again later.',
      };
    }
  }

  const code = generateSixDigitWhatsappOtp();
  let codeHash: string;
  try {
    codeHash = hashWhatsappOtp(phoneE164, purpose, code, params.secretOverride);
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err?.message || 'OTP signing secret is not configured on the server.',
    };
  }

  // Invalidate prior unconsumed codes for this phone + purpose
  await supabase
    .from('whatsapp_otps')
    .update({ consumed_at: nowIso })
    .eq('phone', phoneE164)
    .eq('purpose', purpose)
    .is('consumed_at', null);

  const { data: insertedRow, error: insertErr } = await supabase
    .from('whatsapp_otps')
    .insert({
      phone: phoneE164,
      purpose,
      code_hash: codeHash,
      attempts: 0,
      max_attempts: WA_OTP_MAX_ATTEMPTS,
      client_ip: cleanIp,
      source,
      expires_at: expiresAtIso,
      created_at: nowIso,
    })
    .select('id')
    .single();

  if (insertErr || !insertedRow?.id) {
    console.error('[WhatsApp OTP] Failed to store hashed OTP:', insertErr?.message || insertErr);
    return {
      ok: false,
      status: 500,
      error: 'Unable to store verification code right now.',
    };
  }

  const message = `Your CraftoLearn verification code is ${code}. Valid for ${WA_OTP_EXPIRY_MINUTES} minutes.`;
  const workerSend = params.sendWorkerFn || sendWhatsappOtpViaWorker;
  const sendRes = await workerSend(phoneDigits, message);

  if (!sendRes.ok) {
    // Expire immediately so an undelivered OTP can never be guessed or used
    await supabase
      .from('whatsapp_otps')
      .update({ expires_at: nowIso, consumed_at: nowIso })
      .eq('id', insertedRow.id);

    return {
      ok: false,
      status: sendRes.status || 502,
      error: sendRes.error || 'Unable to send WhatsApp OTP right now.',
    };
  }

  return {
    ok: true,
    status: 200,
    data: {
      phone: phoneE164,
      cooldownSeconds: WA_OTP_COOLDOWN_SECONDS,
      expiresInMinutes: WA_OTP_EXPIRY_MINUTES,
    },
  };
}

export interface VerifyWhatsappOtpResult {
  ok: boolean;
  status: number;
  error?: string;
}

export async function verifyWhatsappOtp(params: {
  phone: unknown;
  purpose?: WhatsappOtpPurpose;
  code: unknown;
  consume?: boolean;
  supabaseOverride?: any;
  secretOverride?: string;
  nowMs?: number;
}): Promise<VerifyWhatsappOtpResult> {
  const phoneE164 = normalizeIndianPhoneE164(params.phone);
  const code = String(params.code || '').trim();
  const purpose: WhatsappOtpPurpose = params.purpose === 'verify_phone' ? 'verify_phone' : 'login';
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!phoneE164) {
    return { ok: false, status: 400, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, error: 'Please enter a valid 6-digit verification code.' };
  }

  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  const { data: row, error: fetchErr } = await supabase
    .from('whatsapp_otps')
    .select('*')
    .eq('phone', phoneE164)
    .eq('purpose', purpose)
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchErr || !row) {
    return {
      ok: false,
      status: 400,
      error: 'No active verification code found. Please request a new OTP.',
    };
  }

  const expiresMs = new Date(row.expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    await supabase.from('whatsapp_otps').update({ consumed_at: nowIso }).eq('id', row.id);
    return {
      ok: false,
      status: 400,
      error: 'This verification code has expired. Please request a new OTP.',
    };
  }

  const maxAttempts = Number(row.max_attempts || WA_OTP_MAX_ATTEMPTS);
  const currentAttempts = Number(row.attempts || 0);
  if (currentAttempts >= maxAttempts) {
    await supabase.from('whatsapp_otps').update({ consumed_at: nowIso }).eq('id', row.id);
    return {
      ok: false,
      status: 429,
      error: 'Too many incorrect attempts. Please request a new WhatsApp OTP.',
    };
  }

  let expectedHash = '';
  try {
    expectedHash = hashWhatsappOtp(phoneE164, purpose, code, params.secretOverride);
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err?.message || 'OTP signing secret is not configured on the server.',
    };
  }

  const isMatch = timingSafeEqualHex(String(row.code_hash || ''), expectedHash);
  if (!isMatch) {
    const nextAttempts = currentAttempts + 1;
    const lockedOut = nextAttempts >= maxAttempts;
    await supabase
      .from('whatsapp_otps')
      .update({
        attempts: nextAttempts,
        ...(lockedOut ? { consumed_at: nowIso } : {}),
      })
      .eq('id', row.id);

    const remaining = Math.max(0, maxAttempts - nextAttempts);
    return {
      ok: false,
      status: lockedOut ? 429 : 400,
      error: lockedOut
        ? 'Too many incorrect attempts. This code is now locked — please request a new OTP.'
        : `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    };
  }

  if (params.consume !== false) {
    const { data: consumed, error: consumeErr } = await supabase
      .from('whatsapp_otps')
      .update({ consumed_at: nowIso })
      .eq('id', row.id)
      .is('consumed_at', null)
      .select('id');

    if (consumeErr || !Array.isArray(consumed) || consumed.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'This verification code has already been used. Please request a new OTP.',
      };
    }
  }

  return { ok: true, status: 200 };
}

export interface CompleteWhatsappOtpAuthResult {
  ok: boolean;
  status: number;
  error?: string;
  data?: {
    access_token: string;
    refresh_token: string;
    expires_at: number | null;
    linkedExistingAccount: boolean;
    isNewUser: boolean;
    needsProfileCompletion: boolean;
    user: ReturnType<typeof formatAuthUserSummary> & {
      fullName: string;
      profileCompleted: boolean;
      educationLevel: string;
      institution: string;
      stemFocus: string[];
      city: string;
      state: string;
      authProvider: string;
    };
  };
}

/**
 * Verifies a 6-digit WhatsApp OTP, finds or creates the linked Supabase Auth account,
 * checks blocked status, syncs public.users (auth_provider: 'whatsapp_otp'), and mints
 * a fresh session using an ephemeral anon client (never mutating supabaseAdmin or
 * overwriting an existing user's password).
 */
export async function completeWhatsappOtpAuth(params: {
  phone: unknown;
  code: unknown;
  purpose?: WhatsappOtpPurpose;
  supabaseOverride?: any;
  createAuthClientFn?: () => any;
  secretOverride?: string;
  nowMs?: number;
}): Promise<CompleteWhatsappOtpAuthResult> {
  const phoneE164 = normalizeIndianPhoneE164(params.phone);
  const phoneDigits = normalizeIndianPhoneDigits(params.phone);
  const code = String(params.code || '').trim();

  if (!phoneE164 || !phoneDigits) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid 10-digit Indian mobile number.',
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

  // Strictly match ONLY accounts with phone = normalizedPhone AND phone_verified = true.
  // An unverified phone on another user must NEVER hijack login.
  const existingUserRow = await findVerifiedUserByPhone(supabase, phoneE164);
  const linkedExistingAccount = Boolean(existingUserRow?.id);

  if (
    existingUserRow &&
    (existingUserRow.is_blocked === true || existingUserRow?.data?.isBlocked === true)
  ) {
    return {
      ok: false,
      status: 403,
      error: SUSPENDED_ACCOUNT_MESSAGE,
    };
  }

  // Verify & atomically consume OTP
  const otpRes = await verifyWhatsappOtp({
    phone: phoneE164,
    purpose: params.purpose || 'login',
    code,
    consume: true,
    supabaseOverride: supabase,
    secretOverride: params.secretOverride,
    nowMs: params.nowMs,
  });

  if (!otpRes.ok) {
    return {
      ok: false,
      status: otpRes.status,
      error: otpRes.error || 'Invalid or expired verification code.',
    };
  }

  const syntheticEmail = buildSyntheticWhatsappEmail(phoneDigits);
  let targetUserId = existingUserRow?.id ? String(existingUserRow.id) : '';
  let targetEmail = '';
  let generatedPassword: string | null = null;
  let authUserObj: any = null;
  let isNewUser = false;

  if (linkedExistingAccount && targetUserId) {
    // Log directly into the existing verified account WITHOUT overwriting password or auth_provider
    try {
      const { data: gotUser } = await supabase.auth.admin.getUserById(targetUserId);
      if (gotUser?.user) {
        authUserObj = gotUser.user;
        targetEmail = String(gotUser.user.email || '').trim().toLowerCase();
      }
    } catch {
      // Fallback to stored email below
    }
    if (!targetEmail) {
      targetEmail = String(existingUserRow?.email || existingUserRow?.data?.email || '')
        .trim()
        .toLowerCase();
    }
    if (!targetEmail) {
      return {
        ok: false,
        status: 500,
        error: 'Unable to locate the email linked to this verified account.',
      };
    }
  } else {
    // No verified user owns this phone yet: create a new confirmed WhatsApp Auth user
    generatedPassword = crypto.randomBytes(24).toString('base64url');
    const displayName = `Learner ${phoneDigits.slice(-4)}`;

    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: syntheticEmail,
      password: generatedPassword,
      phone: phoneE164,
      phone_confirm: true,
      email_confirm: true,
      user_metadata: {
        name: displayName,
        full_name: displayName,
        phone: phoneE164,
        phone_verified: true,
        auth_provider: 'whatsapp_otp',
      },
    });

    if (createErr || !created?.user) {
      const errMsg = String(createErr?.message || '');
      if (/already.*(registered|exists)|duplicate/i.test(errMsg)) {
        // Recover ONLY an existing synthetic WhatsApp auth user (NEVER an unverified email user)
        const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
        const matchedSynthetic = (listData?.users || []).find(
          (u: any) => String(u?.email || '').trim().toLowerCase() === syntheticEmail
        );

        if (matchedSynthetic?.id) {
          targetUserId = String(matchedSynthetic.id);
          targetEmail = syntheticEmail;
          authUserObj = matchedSynthetic;
          generatedPassword = null;
        } else {
          return {
            ok: false,
            status: 409,
            error:
              'This phone number is registered with an email account that has not verified WhatsApp login yet. Please sign in with Email and verify your number in Account Settings.',
          };
        }
      } else {
        return {
          ok: false,
          status: 400,
          error: errMsg || 'Unable to create WhatsApp account.',
        };
      }
    } else {
      targetUserId = String(created.user.id);
      targetEmail = String(created.user.email || syntheticEmail).trim().toLowerCase();
      authUserObj = created.user;
      isNewUser = true;
    }
  }

  // Final blocked guard after resolving targetUserId
  if (await isUserBlockedInDb(supabase, targetUserId)) {
    return {
      ok: false,
      status: 403,
      error: SUSPENDED_ACCOUNT_MESSAGE,
    };
  }

  const nowIso = new Date(params.nowMs ?? Date.now()).toISOString();
  let syncedRole = String(existingUserRow?.role || existingUserRow?.data?.role || 'customer');
  let syncedName = String(
    existingUserRow?.name ||
      existingUserRow?.data?.name ||
      authUserObj?.user_metadata?.full_name ||
      authUserObj?.user_metadata?.name ||
      `Learner ${phoneDigits.slice(-4)}`
  );
  let syncedEmail = targetEmail;
  let syncedPhone = phoneE164;

  if (linkedExistingAccount) {
    // Only touch last_login_at (and updated_at); preserve original auth_provider, role, email, and password
    const existingData =
      existingUserRow?.data && typeof existingUserRow.data === 'object'
        ? { ...existingUserRow.data }
        : {};
    const nextData = {
      ...existingData,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
      phoneVerified: true,
    };
    const patchRes = await supabase
      .from('users')
      .update({
        last_login_at: nowIso,
        updated_at: nowIso,
        data: nextData,
      })
      .eq('id', targetUserId);
    if (patchRes?.error && isMissingColumnError(patchRes.error)) {
      await supabase
        .from('users')
        .update({
          updated_at: nowIso,
          data: nextData,
        })
        .eq('id', targetUserId);
    }
    syncedEmail = String(existingUserRow?.email || targetEmail).trim().toLowerCase();
    syncedPhone = String(existingUserRow?.phone || phoneE164).trim();
  } else {
    // Sync new synthetic WhatsApp account to public.users & public.profiles
    const synced = await upsertUnifiedUserRecord({
      supabaseOverride: supabase,
      id: targetUserId,
      email: targetEmail,
      phone: phoneE164,
      name: syncedName,
      authProvider: 'whatsapp_otp',
      preserveExistingRole: true,
      preserveExistingProvider: true,
      updateLastLogin: true,
      phoneVerified: true,
    });
    syncedRole = synced.role;
    syncedName = synced.name;
    syncedEmail = synced.email || targetEmail;
    syncedPhone = synced.phone || phoneE164;
  }

  // Mint session via fresh ephemeral anon client (NEVER mutates supabaseAdmin)
  const authClientFactory = params.createAuthClientFn || createEphemeralAuthClient;
  const authClient = authClientFactory();

  let session: any = null;
  let sessionUser: any = authUserObj;

  try {
    const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: targetEmail,
    });

    const hashedToken = linkData?.properties?.hashed_token;
    if (!linkErr && hashedToken) {
      const { data: verifyData, error: verifyErr } = await authClient.auth.verifyOtp({
        token_hash: hashedToken,
        type: 'magiclink',
      });
      if (!verifyErr && verifyData?.session) {
        session = verifyData.session;
        sessionUser = verifyData.user || sessionUser;
      }
    }
  } catch (mintErr: any) {
    console.warn('[WhatsApp OTP] generateLink session mint fallback:', mintErr?.message || mintErr);
  }

  // Safe fallback ONLY for brand-new synthetic accounts where we hold the just-generated password.
  // Existing linked email accounts NEVER fall back to password login.
  if (!session && !linkedExistingAccount && generatedPassword) {
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: targetEmail,
      password: generatedPassword,
    });
    if (!signInErr && signInData?.session) {
      session = signInData.session;
      sessionUser = signInData.user || sessionUser;
    }
  }

  if (!session || !sessionUser) {
    return {
      ok: false,
      status: 500,
      error: 'Phone verified, but unable to start your session. Please try again.',
    };
  }

  // Fetch latest row for accurate profile completeness check (non-fatal fallback)
  let latestUserRow: Record<string, any> | null = existingUserRow;
  if (!linkedExistingAccount) {
    try {
      const freshRes = await supabase
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();
      if (!freshRes?.error && freshRes?.data) {
        latestUserRow = freshRes.data;
      }
    } catch {
      latestUserRow = existingUserRow;
    }
  }

  const profileSnapshot = extractExtendedProfile(
    latestUserRow || {
      id: targetUserId,
      email: syncedEmail || targetEmail,
      name: syncedName,
      phone: syncedPhone || phoneE164,
      phone_verified: true,
      role: syncedRole,
      auth_provider: linkedExistingAccount
        ? existingUserRow?.auth_provider || 'email_password'
        : 'whatsapp_otp',
    },
    sessionUser
  );

  // Existing verified Email accounts linked with WhatsApp never get trapped in /complete-profile
  const needsProfileCompletion = linkedExistingAccount
    ? false
    : isNewUser || !isProfileComplete(latestUserRow, sessionUser);

  const profileRole = syncedRole === 'customer' ? 'student' : syncedRole;
  return {
    ok: true,
    status: 200,
    data: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at ?? null,
      linkedExistingAccount,
      isNewUser,
      needsProfileCompletion,
      user: {
        ...formatAuthUserSummary(sessionUser, {
          email: syncedEmail || targetEmail,
          full_name: syncedName,
          phone: syncedPhone || phoneE164,
          role: profileRole,
          phoneVerified: true,
        }),
        fullName: profileSnapshot.fullName || syncedName,
        profileCompleted: !needsProfileCompletion,
        educationLevel: profileSnapshot.educationLevel,
        institution: profileSnapshot.institution,
        stemFocus: profileSnapshot.stemFocus,
        city: profileSnapshot.city,
        state: profileSnapshot.state,
        authProvider:
          profileSnapshot.authProvider ||
          (linkedExistingAccount ? 'email_password' : 'whatsapp_otp'),
      },
    },
  };
}

/**
 * Step 1 of Account Settings "Verify & Link WhatsApp Number":
 * Rejects phones already verified on another account (409) and dispatches a verify_phone OTP.
 */
export async function requestLinkPhoneOtp(params: {
  userId: string;
  phone: unknown;
  clientIp?: string | null;
  source?: 'web' | 'mobile';
  supabaseOverride?: any;
  secretOverride?: string;
  sendWorkerFn?: WorkerSendFn;
  nowMs?: number;
}): Promise<RequestWhatsappOtpResult> {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const phoneE164 = normalizeIndianPhoneE164(params.phone);
  if (!phoneE164) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid 10-digit Indian mobile number.',
    };
  }

  const supabase = params.supabaseOverride || requireSupabaseAdmin();
  const existingOwner = await findVerifiedUserByPhone(supabase, phoneE164);

  if (existingOwner && String(existingOwner.id) !== cleanUserId) {
    return {
      ok: false,
      status: 409,
      error: 'This WhatsApp number is already linked to another CraftoLearn account.',
    };
  }

  if (existingOwner && String(existingOwner.id) === cleanUserId) {
    return {
      ok: false,
      status: 409,
      error: 'This WhatsApp number is already verified on your account.',
    };
  }

  return requestWhatsappOtp({
    phone: phoneE164,
    purpose: 'verify_phone',
    clientIp: params.clientIp,
    source: params.source || 'web',
    supabaseOverride: supabase,
    secretOverride: params.secretOverride,
    sendWorkerFn: params.sendWorkerFn,
    nowMs: params.nowMs,
  });
}

export interface VerifyAndLinkPhoneResult {
  ok: boolean;
  status: number;
  error?: string;
  data?: {
    phone: string;
    phoneVerified: true;
  };
}

/**
 * Step 2 of Account Settings "Verify & Link WhatsApp Number":
 * Verifies the verify_phone OTP, guarantees uniqueness across verified accounts (409),
 * clears stale unverified duplicates holding this phone on other users, updates public.users
 * (preserving original auth_provider, email, role, and password), and syncs auth.users metadata.
 */
export async function verifyAndLinkPhoneOtp(params: {
  userId: string;
  phone: unknown;
  code: unknown;
  supabaseOverride?: any;
  secretOverride?: string;
  nowMs?: number;
}): Promise<VerifyAndLinkPhoneResult> {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const phoneE164 = normalizeIndianPhoneE164(params.phone);
  const code = String(params.code || '').trim();
  if (!phoneE164) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid 10-digit Indian mobile number.',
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

  // Check uniqueness BEFORE consuming OTP
  const existingOwner = await findVerifiedUserByPhone(supabase, phoneE164);
  if (existingOwner && String(existingOwner.id) !== cleanUserId) {
    return {
      ok: false,
      status: 409,
      error: 'This WhatsApp number is already linked to another CraftoLearn account.',
    };
  }

  const otpRes = await verifyWhatsappOtp({
    phone: phoneE164,
    purpose: 'verify_phone',
    code,
    consume: true,
    supabaseOverride: supabase,
    secretOverride: params.secretOverride,
    nowMs: params.nowMs,
  });

  if (!otpRes.ok) {
    return {
      ok: false,
      status: otpRes.status,
      error: otpRes.error || 'Invalid or expired verification code.',
    };
  }

  const nowIso = new Date(params.nowMs ?? Date.now()).toISOString();
  const digits10 = phoneE164.replace(/\D+/g, '').slice(-10);
  const digits12 = `91${digits10}`;

  // Clear stale UNVERIFIED duplicates on other user rows holding the same phone number
  try {
    const staleRes = await supabase
      .from('users')
      .select('id, phone, phone_verified, data')
      .in('phone', [phoneE164, digits12, digits10])
      .limit(20);
    if (!staleRes?.error && Array.isArray(staleRes.data)) {
      for (const row of staleRes.data) {
        if (String(row.id) === cleanUserId) continue;
        const verified = row.phone_verified === true || row?.data?.phoneVerified === true;
        if (!verified) {
          const nextStaleData =
            row?.data && typeof row.data === 'object' ? { ...row.data } : {};
          delete nextStaleData.phone;
          nextStaleData.phoneVerified = false;
          nextStaleData.updatedAt = nowIso;
          await supabase
            .from('users')
            .update({
              phone: null,
              updated_at: nowIso,
              data: nextStaleData,
            })
            .eq('id', row.id);
        }
      }
    }
  } catch {
    // Non-fatal cleanup
  }

  // Fetch current user row so we preserve auth_provider, email, role, and profile fields
  const { data: currentRow } = await supabase
    .from('users')
    .select('*')
    .eq('id', cleanUserId)
    .maybeSingle();

  const existingData =
    currentRow?.data && typeof currentRow.data === 'object' ? { ...currentRow.data } : {};
  const nextData = {
    ...existingData,
    uid: cleanUserId,
    phone: phoneE164,
    phoneVerified: true,
    updatedAt: nowIso,
  };

  let updateErr: any = null;
  if (currentRow) {
    const res = await supabase
      .from('users')
      .update({
        phone: phoneE164,
        phone_verified: true,
        updated_at: nowIso,
        data: nextData,
      })
      .eq('id', cleanUserId);
    updateErr = res?.error || null;
    if (updateErr && isMissingColumnError(updateErr)) {
      const retryV1 = await supabase
        .from('users')
        .update({
          phone: phoneE164,
          updated_at: nowIso,
          data: nextData,
        })
        .eq('id', cleanUserId);
      updateErr = retryV1?.error || null;
      if (updateErr && isMissingColumnError(updateErr)) {
        const retryCore = await supabase
          .from('users')
          .update({
            updated_at: nowIso,
            data: nextData,
          })
          .eq('id', cleanUserId);
        updateErr = retryCore?.error || null;
      }
    }
  } else {
    const res = await supabase.from('users').upsert({
      id: cleanUserId,
      phone: phoneE164,
      phone_verified: true,
      updated_at: nowIso,
      data: nextData,
    });
    updateErr = res?.error || null;
    if (updateErr && isMissingColumnError(updateErr)) {
      const retryCore = await supabase.from('users').upsert({
        id: cleanUserId,
        updated_at: nowIso,
        data: nextData,
      });
      updateErr = retryCore?.error || null;
    }
  }

  if (updateErr) {
    if (String(updateErr?.code || '') === '23505') {
      return {
        ok: false,
        status: 409,
        error: 'This WhatsApp number is already linked to another CraftoLearn account.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: updateErr?.message || 'Unable to link WhatsApp number right now.',
    };
  }

  // Mirror phone to public.profiles (best effort)
  try {
    await supabase
      .from('profiles')
      .update({ phone: phoneE164, updated_at: nowIso })
      .eq('id', cleanUserId);
  } catch {
    // Non-fatal
  }

  // Sync verified phone into auth.users metadata (never touches password or email)
  try {
    const { data: gotAuth } = await supabase.auth.admin.getUserById(cleanUserId);
    const existingMeta =
      gotAuth?.user?.user_metadata && typeof gotAuth.user.user_metadata === 'object'
        ? gotAuth.user.user_metadata
        : {};
    await supabase.auth.admin.updateUserById(cleanUserId, {
      user_metadata: {
        ...existingMeta,
        phone: phoneE164,
        phone_verified: true,
      },
    });
  } catch {
    // Non-fatal; public.users is the source of truth
  }

  return {
    ok: true,
    status: 200,
    data: {
      phone: phoneE164,
      phoneVerified: true,
    },
  };
}

