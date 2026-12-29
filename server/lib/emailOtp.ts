import crypto from 'node:crypto';
import {
  escapeHtml,
  isValidEmailAddress,
  renderBrandedEmail,
  sendEmail,
  SendEmailOptions,
  SendEmailResult,
} from './mailer.js';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export type OtpPurpose = 'signup' | 'verify_email';

export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_PER_EMAIL_HOUR = 5;
export const OTP_MAX_PER_IP_HOUR = 15;
export const OTP_MAX_ATTEMPTS = 5;

const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32).toString('hex');

export function normalizeOtpEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function normalizeOtpPurpose(raw: unknown): OtpPurpose {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'verify_email') return 'verify_email';
  return 'signup';
}

export function extractClientIp(headers: Record<string, any>, fallbackIp?: string): string | null {
  const xff = headers?.['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff : '';
  const first = raw.split(',')[0]?.trim();
  if (first) return first.slice(0, 64);
  if (typeof fallbackIp === 'string' && fallbackIp.trim()) {
    return fallbackIp.trim().slice(0, 64);
  }
  return null;
}

function getOtpSigningSecret(secretOverride?: string): string {
  return (
    secretOverride ||
    process.env.OTP_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SMTP_PASS ||
    EPHEMERAL_OTP_SECRET
  );
}

export function hashEmailOtp(
  email: string,
  purpose: OtpPurpose,
  code: string,
  secretOverride?: string
): string {
  const normalized = normalizeOtpEmail(email);
  const payload = `${normalized}:${purpose}:${String(code).trim()}`;
  return crypto
    .createHmac('sha256', getOtpSigningSecret(secretOverride))
    .update(payload, 'utf8')
    .digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export async function checkDuplicateSignupEmail(
  supabase: any,
  email: string
): Promise<boolean> {
  const normalized = normalizeOtpEmail(email);
  if (!normalized) return false;

  const checkTable = async (table: 'profiles' | 'users'): Promise<boolean> => {
    try {
      const q = supabase.from(table).select('id, email');
      const res =
        typeof q.ilike === 'function'
          ? await q.ilike('email', normalized).limit(1)
          : await q.eq('email', normalized).limit(1);
      if (!res?.error && Array.isArray(res?.data) && res.data.length > 0) {
        return res.data.some((row: any) => normalizeOtpEmail(row?.email) === normalized || !row?.email);
      }
      return false;
    } catch {
      return false;
    }
  };

  const [inProfiles, inUsers] = await Promise.all([checkTable('profiles'), checkTable('users')]);
  return inProfiles || inUsers;
}

export interface RequestEmailOtpResult {
  ok: boolean;
  status: number;
  error?: string;
  retryAfterSeconds?: number;
  data?: {
    sent: true;
    cooldownSeconds: number;
    expiresInMinutes: number;
  };
}

export async function requestEmailOtp(params: {
  supabaseOverride?: any;
  email: unknown;
  purpose?: unknown;
  clientIp?: string | null;
  source?: 'web' | 'mobile' | string;
  secretOverride?: string;
  sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
  nowMs?: number;
}): Promise<RequestEmailOtpResult> {
  const email = normalizeOtpEmail(params.email);
  const purpose = normalizeOtpPurpose(params.purpose);
  const source = String(params.source || 'web').trim().toLowerCase() === 'mobile' ? 'mobile' : 'web';
  const clientIp = params.clientIp ? String(params.clientIp).trim().slice(0, 64) : null;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hourAgoMs = nowMs - 60 * 60 * 1000;

  if (!isValidEmailAddress(email)) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a valid email address.',
    };
  }

  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  if (purpose === 'signup') {
    const exists = await checkDuplicateSignupEmail(supabase, email);
    if (exists) {
      return {
        ok: false,
        status: 409,
        error: 'An account with this email already exists. Please sign in.',
      };
    }
  }

  // Load recent OTP rows for this email & purpose (cooldown + 5/hour cap)
  const { data: emailRowsData, error: emailFetchErr } = await supabase
    .from('email_otps')
    .select('id, email, purpose, created_at, consumed_at')
    .eq('email', email)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(50);

  if (emailFetchErr) {
    throw emailFetchErr;
  }

  const emailRows = (Array.isArray(emailRowsData) ? emailRowsData : [])
    .filter((r: any) => normalizeOtpEmail(r.email) === email && String(r.purpose) === purpose)
    .sort((a: any, b: any) => Date.parse(String(b.created_at || '')) - Date.parse(String(a.created_at || '')));

  if (emailRows.length > 0) {
    const latestMs = Date.parse(String(emailRows[0].created_at || ''));
    if (Number.isFinite(latestMs)) {
      const elapsedSec = Math.floor((nowMs - latestMs) / 1000);
      if (elapsedSec >= 0 && elapsedSec < OTP_COOLDOWN_SECONDS) {
        const retryAfterSeconds = Math.max(1, OTP_COOLDOWN_SECONDS - elapsedSec);
        return {
          ok: false,
          status: 429,
          error: 'Please wait before requesting another code.',
          retryAfterSeconds,
        };
      }
    }
  }

  const recentEmailCount = emailRows.filter((r: any) => {
    const ts = Date.parse(String(r.created_at || ''));
    return Number.isFinite(ts) && ts >= hourAgoMs;
  }).length;

  if (recentEmailCount >= OTP_MAX_PER_EMAIL_HOUR) {
    return {
      ok: false,
      status: 429,
      error: 'Too many verification codes requested for this email. Please try again in an hour.',
      retryAfterSeconds: 3600,
    };
  }

  // Per-IP hourly rate limit (15/hour)
  if (clientIp) {
    const { data: ipRowsData, error: ipErr } = await supabase
      .from('email_otps')
      .select('id, client_ip, created_at')
      .eq('client_ip', clientIp)
      .order('created_at', { ascending: false })
      .limit(50);

    if (!ipErr && Array.isArray(ipRowsData)) {
      const recentIpCount = ipRowsData.filter((r: any) => {
        const ts = Date.parse(String(r.created_at || ''));
        return String(r.client_ip || '') === clientIp && Number.isFinite(ts) && ts >= hourAgoMs;
      }).length;
      if (recentIpCount >= OTP_MAX_PER_IP_HOUR) {
        return {
          ok: false,
          status: 429,
          error: 'Too many verification requests from this network. Please try again later.',
          retryAfterSeconds: 3600,
        };
      }
    }
  }

  // Generate cryptographically secure 6-digit OTP & store ONLY HMAC-SHA256 hash
  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = hashEmailOtp(email, purpose, code, params.secretOverride);
  const expiresAtIso = new Date(nowMs + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // Invalidate any prior unconsumed OTPs for (email, purpose)
  for (const prev of emailRows) {
    if (!prev.consumed_at && prev.id) {
      await supabase
        .from('email_otps')
        .update({ consumed_at: nowIso })
        .eq('id', prev.id);
    }
  }

  const insertedId = crypto.randomUUID();
  const { error: insertErr } = await supabase.from('email_otps').insert({
    id: insertedId,
    email,
    purpose,
    code_hash: codeHash,
    attempts: 0,
    max_attempts: OTP_MAX_ATTEMPTS,
    client_ip: clientIp,
    source,
    expires_at: expiresAtIso,
    consumed_at: null,
    created_at: nowIso,
  });

  if (insertErr) {
    throw insertErr;
  }

  const title = purpose === 'signup' ? 'Verify your CraftoLearn email' : 'Your verification code';
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hello Maker,</p>
    <p style="margin:0 0 8px 0;">
      Use the 6-digit verification code below to confirm <strong>${escapeHtml(email)}</strong> and continue on CraftoLearn:
    </p>
  `;
  const html = renderBrandedEmail({
    title,
    preheader: `Your CraftoLearn verification code is ${code}`,
    bodyHtml,
    otpCode: code,
    footerNote: 'If you did not request this verification code, you can safely ignore this email.',
  });
  const text = `Your CraftoLearn verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Never share this code with anyone.\n\nCraftoLearn · by Origlena · craftolearn@gmail.com`;

  const mailer = params.sendEmailFn || sendEmail;
  const mailRes = await mailer({
    to: email,
    subject: `${code} is your CraftoLearn verification code`,
    html,
    text,
    category: 'otp',
    source,
    metadata: { purpose },
    supabaseOverride: supabase,
  });

  if (!mailRes.ok) {
    // Expire the undelivered OTP so user is not blocked by an unreceived token
    try {
      await supabase.from('email_otps').update({ consumed_at: nowIso }).eq('id', insertedId);
    } catch {
      // Ignore cleanup errors
    }
    return {
      ok: false,
      status: mailRes.configured ? 502 : 503,
      error: mailRes.error || 'Unable to send verification email right now. Please try again.',
    };
  }

  return {
    ok: true,
    status: 200,
    data: {
      sent: true,
      cooldownSeconds: OTP_COOLDOWN_SECONDS,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
    },
  };
}

export interface VerifyEmailOtpResult {
  ok: boolean;
  status: number;
  error?: string;
  otpId?: string;
  attemptsRemaining?: number;
}

export async function verifyEmailOtp(params: {
  supabaseOverride?: any;
  email: unknown;
  purpose?: unknown;
  code: unknown;
  consume?: boolean;
  secretOverride?: string;
  nowMs?: number;
}): Promise<VerifyEmailOtpResult> {
  const email = normalizeOtpEmail(params.email);
  const purpose = normalizeOtpPurpose(params.purpose);
  const code = String(params.code || '').trim();
  const shouldConsume = params.consume !== false;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!isValidEmailAddress(email)) {
    return { ok: false, status: 400, error: 'Please enter a valid email address.' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, error: 'Please enter a valid 6-digit verification code.' };
  }

  const supabase = params.supabaseOverride || requireSupabaseAdmin();
  const { data: rowsData, error: fetchErr } = await supabase
    .from('email_otps')
    .select('*')
    .eq('email', email)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(20);

  if (fetchErr) {
    throw fetchErr;
  }

  const activeRows = (Array.isArray(rowsData) ? rowsData : [])
    .filter(
      (r: any) =>
        normalizeOtpEmail(r.email) === email &&
        String(r.purpose) === purpose &&
        !r.consumed_at
    )
    .sort((a: any, b: any) => Date.parse(String(b.created_at || '')) - Date.parse(String(a.created_at || '')));

  if (activeRows.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'No active verification code found. Please request a new code.',
    };
  }

  const record = activeRows[0];
  const expiresMs = Date.parse(String(record.expires_at || ''));
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    await supabase.from('email_otps').update({ consumed_at: nowIso }).eq('id', record.id);
    return {
      ok: false,
      status: 400,
      error: 'This verification code has expired. Please request a new code.',
    };
  }

  const maxAttempts = Number(record.max_attempts || OTP_MAX_ATTEMPTS);
  const currentAttempts = Number(record.attempts || 0);
  if (currentAttempts >= maxAttempts) {
    return {
      ok: false,
      status: 429,
      error: 'Too many incorrect attempts. Please request a new verification code.',
      attemptsRemaining: 0,
    };
  }

  const expectedHash = hashEmailOtp(email, purpose, code, params.secretOverride);
  const matches = timingSafeHexEqual(String(record.code_hash || ''), expectedHash);

  if (!matches) {
    const nextAttempts = currentAttempts + 1;
    const remaining = Math.max(0, maxAttempts - nextAttempts);
    await supabase
      .from('email_otps')
      .update({
        attempts: nextAttempts,
        ...(remaining === 0 ? { consumed_at: nowIso } : {}),
      })
      .eq('id', record.id);

    if (remaining === 0) {
      return {
        ok: false,
        status: 429,
        error: 'Too many incorrect attempts. Please request a new verification code.',
        attemptsRemaining: 0,
      };
    }
    return {
      ok: false,
      status: 400,
      error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      attemptsRemaining: remaining,
    };
  }

  if (shouldConsume) {
    // Atomic conditional consumption so a code can never be reused under concurrent requests
    let consumeQuery = supabase
      .from('email_otps')
      .update({ consumed_at: nowIso })
      .eq('id', record.id);
    if (typeof consumeQuery.is === 'function') {
      consumeQuery = consumeQuery.is('consumed_at', null);
    }
    const consumeRes =
      typeof consumeQuery.select === 'function'
        ? await consumeQuery.select('id, consumed_at')
        : await consumeQuery;

    if (consumeRes?.error) throw consumeRes.error;
    if (Array.isArray(consumeRes?.data) && consumeRes.data.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'This verification code has already been used. Please request a new code.',
      };
    }
  }

  return {
    ok: true,
    status: 200,
    otpId: String(record.id),
  };
}
