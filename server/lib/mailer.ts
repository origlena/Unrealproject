import nodemailer from 'nodemailer';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export const DEFAULT_SMTP_HOST = 'smtp.gmail.com';
export const DEFAULT_SMTP_PORT = 465;
export const DEFAULT_SMTP_USER = 'craftolearn@gmail.com';
export const DEFAULT_SMTP_FROM_NAME = 'CraftoLearn';
export const DAILY_EMAIL_SOFT_LIMIT = 400;
export const GMAIL_DAILY_LIMIT = 500;

export type EmailCategory =
  | 'otp'
  | 'ai_support'
  | 'test'
  | 'order'
  | 'certificate'
  | 'support'
  | 'general';

export type EmailSource = 'web' | 'mobile' | 'admin_ai' | 'admin_manual' | 'server';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  supportEmail: string;
  configured: boolean;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  category: EmailCategory | string;
  source: EmailSource | string;
  triggeredBy?: string | null;
  metadata?: Record<string, any>;
  supabaseOverride?: any;
  createTransportFn?: typeof nodemailer.createTransport;
}

export interface SendEmailResult {
  ok: boolean;
  configured: boolean;
  messageId: string | null;
  fromEmail: string;
  toEmail: string;
  error?: string;
}

export interface BrandedEmailOptions {
  title: string;
  preheader?: string;
  bodyHtml: string;
  otpCode?: string;
  footerNote?: string;
}

export interface EmailLogEntry {
  id: string;
  to_email: string;
  from_email: string;
  subject: string;
  category: string;
  source: string;
  status: 'sent' | 'failed';
  message_id: string | null;
  error_message: string | null;
  triggered_by: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

export interface EmailActivityStatus {
  configured: boolean;
  senderEmail: string;
  fromName: string;
  host: string;
  port: number;
  sentToday: number;
  failedToday: number;
  dailySoftLimit: number;
  gmailDailyLimit: number;
  recentLogs: EmailLogEntry[];
}

function stripHeaderCrLf(value: string): string {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

export function isValidEmailAddress(value: string): boolean {
  const clean = String(value || '').trim();
  if (!clean || clean.length > 254 || /[\r\n\s]/.test(clean)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getSmtpConfig(): SmtpConfig {
  const host = stripHeaderCrLf(process.env.SMTP_HOST || DEFAULT_SMTP_HOST) || DEFAULT_SMTP_HOST;
  const parsedPort = Number(process.env.SMTP_PORT || DEFAULT_SMTP_PORT);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? Math.floor(parsedPort)
    : DEFAULT_SMTP_PORT;
  const rawSecure = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = rawSecure === 'true' || port === 465;

  const user = stripHeaderCrLf(process.env.SMTP_USER || DEFAULT_SMTP_USER).toLowerCase();
  // Strip accidental spaces copied from Gmail's 4x4 App Password display
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const fromName =
    stripHeaderCrLf(process.env.SMTP_FROM_NAME || DEFAULT_SMTP_FROM_NAME) || DEFAULT_SMTP_FROM_NAME;
  const supportEmail =
    stripHeaderCrLf(process.env.SUPPORT_EMAIL || process.env.VITE_SUPPORT_EMAIL || user || DEFAULT_SMTP_USER).toLowerCase() ||
    DEFAULT_SMTP_USER;

  return {
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    supportEmail,
    configured: Boolean(user && pass && isValidEmailAddress(user)),
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig().configured;
}

function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|tr|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&middot;/gi, '·')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function plainTextToHtml(text: string, title: string): string {
  const escaped = escapeHtml(text).replace(/\r?\n/g, '<br/>');
  return renderBrandedEmail({
    title,
    bodyHtml: `<p style="margin:0;color:#1F2933;font-size:14px;line-height:22px;">${escaped}</p>`,
  });
}

export interface RenderOtpEmailOptions {
  code: string;
  email: string;
  purpose?: 'signup' | 'verify_email';
  expiresInMinutes?: number;
}

export function renderOtpEmail(options: RenderOtpEmailOptions): {
  subject: string;
  text: string;
  html: string;
} {
  const cfg = getSmtpConfig();
  const safeCode = escapeHtml(String(options.code || '').trim());
  const safeEmail = escapeHtml(String(options.email || '').trim().toLowerCase());
  const expiresMinutes = Number.isFinite(options.expiresInMinutes) && Number(options.expiresInMinutes) > 0
    ? Math.floor(Number(options.expiresInMinutes))
    : 10;
  const reasonLabel =
    options.purpose === 'verify_email'
      ? 'CraftoLearn email verification'
      : 'CraftoLearn account signup';

  const subject = 'Your CraftoLearn verification code';

  const text = [
    'Hello,',
    '',
    `You received this email for your ${reasonLabel} (${String(options.email || '').trim().toLowerCase()}).`,
    '',
    `Your verification code: ${String(options.code || '').trim()}`,
    '',
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'If you did not request this, you can safely ignore this email.',
    '',
    `CraftoLearn · by Origlena · ${cfg.supportEmail}`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7FAF6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111C15;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7FAF6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E1EAE1;border-radius:12px;">
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 16px 0;font-size:17px;line-height:22px;font-weight:700;color:#0D5C23;">CraftoLearn</p>
              <p style="margin:0 0 10px 0;font-size:14px;line-height:22px;color:#111C15;">Hello,</p>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:22px;color:#2E3D33;">
                You received this email for your ${escapeHtml(reasonLabel)} (<strong>${safeEmail}</strong>). Use the verification code below:
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;background-color:#F7FAF6;border:1px solid #C6E6D0;border-radius:8px;">
                <tr>
                  <td style="padding:12px 24px;font-family:'Courier New',Courier,monospace;font-size:28px;line-height:34px;font-weight:700;letter-spacing:6px;color:#0D5C23;">
                    ${safeCode}
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px 0;font-size:13px;line-height:20px;color:#2E3D33;">
                This code expires in ${expiresMinutes} minutes.
              </p>
              <p style="margin:0 0 20px 0;font-size:13px;line-height:20px;color:#5B6B60;">
                If you did not request this, you can safely ignore this email.
              </p>
              <p style="margin:0;padding-top:14px;border-top:1px solid #EEF4EE;font-size:12px;line-height:18px;color:#5B6B60;">
                CraftoLearn &middot; by Origlena &middot; ${escapeHtml(cfg.supportEmail)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export function renderBrandedEmail(options: BrandedEmailOptions): string {
  const cfg = getSmtpConfig();
  const safeTitle = escapeHtml(options.title);
  const safeOtp = options.otpCode ? escapeHtml(options.otpCode) : '';
  const safeFooterNote = options.footerNote
    ? escapeHtml(options.footerNote)
    : 'You are receiving this email because of an action on your CraftoLearn account.';

  const otpBlock = safeOtp
    ? `
      <tr>
        <td style="padding:16px 0 18px 0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7FAF6;border:1px solid #C6E6D0;border-radius:8px;">
            <tr>
              <td style="padding:12px 24px;font-family:'Courier New',Courier,monospace;font-size:28px;line-height:34px;font-weight:700;letter-spacing:6px;color:#0D5C23;">
                ${safeOtp}
              </td>
            </tr>
          </table>
          <p style="margin:10px 0 0 0;font-size:13px;line-height:20px;color:#5B6B60;">
            This code expires in 10 minutes.
          </p>
        </td>
      </tr>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7FAF6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111C15;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7FAF6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #E1EAE1;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0D5C23;padding:18px 24px;text-align:left;">
              <div style="font-size:18px;line-height:22px;font-weight:700;color:#FFFFFF;">CraftoLearn</div>
              <div style="font-size:11px;line-height:16px;color:#D6ECDC;margin-top:2px;">by Origlena</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 24px 18px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <h1 style="margin:0 0 12px 0;font-size:18px;line-height:24px;font-weight:700;color:#111C15;">
                      ${safeTitle}
                    </h1>
                  </td>
                </tr>
                <tr>
                  <td style="font-size:14px;line-height:22px;color:#2E3D33;">
                    ${options.bodyHtml}
                  </td>
                </tr>
                ${otpBlock}
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#F7FAF6;border-top:1px solid #E1EAE1;padding:14px 24px;text-align:left;">
              <p style="margin:0 0 4px 0;font-size:12px;line-height:18px;color:#5B6B60;">
                ${safeFooterNote}
              </p>
              <p style="margin:0;font-size:12px;line-height:18px;color:#0D5C23;">
                CraftoLearn &middot; by Origlena &middot; ${escapeHtml(cfg.supportEmail)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function logEmailAudit(
  supabaseOverride: any,
  entry: {
    to_email: string;
    from_email: string;
    subject: string;
    category: string;
    source: string;
    status: 'sent' | 'failed';
    message_id: string | null;
    error_message: string | null;
    triggered_by: string | null;
    metadata: Record<string, any>;
  }
): Promise<void> {
  try {
    const sb = supabaseOverride ?? getSupabaseAdmin();
    if (!sb) return;
    await sb.from('email_logs').insert({
      to_email: entry.to_email,
      from_email: entry.from_email,
      subject: entry.subject.slice(0, 300),
      category: String(entry.category || 'general').slice(0, 60),
      source: String(entry.source || 'server').slice(0, 60),
      status: entry.status,
      message_id: entry.message_id ? String(entry.message_id).slice(0, 240) : null,
      error_message: entry.error_message ? String(entry.error_message).slice(0, 1000) : null,
      triggered_by: entry.triggered_by ? String(entry.triggered_by).slice(0, 160) : null,
      metadata: entry.metadata || {},
      created_at: new Date().toISOString(),
    });
  } catch (err: any) {
    // Logging issues must never break email delivery
    console.warn('[Mailer] email_logs write skipped:', err?.message || err);
  }
}

/**
 * Serverless-safe SMTP email sender using a fresh non-pooled transporter per send
 * with strict connection/greeting/socket timeouts and guaranteed cleanup.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const cfg = getSmtpConfig();
  const toEmail = stripHeaderCrLf(options.to).toLowerCase();
  const subject = stripHeaderCrLf(options.subject);
  const fromEmail = cfg.user || DEFAULT_SMTP_USER;
  const replyTo = stripHeaderCrLf(options.replyTo || cfg.supportEmail || fromEmail);

  if (!isValidEmailAddress(toEmail)) {
    const error = 'Invalid recipient email address.';
    await logEmailAudit(options.supabaseOverride, {
      to_email: toEmail || '(empty)',
      from_email: fromEmail,
      subject,
      category: options.category,
      source: options.source,
      status: 'failed',
      message_id: null,
      error_message: error,
      triggered_by: options.triggeredBy || null,
      metadata: options.metadata || {},
    });
    return { ok: false, configured: cfg.configured, messageId: null, fromEmail, toEmail, error };
  }

  if (!subject) {
    const error = 'Email subject is required.';
    return { ok: false, configured: cfg.configured, messageId: null, fromEmail, toEmail, error };
  }

  if (!cfg.configured) {
    const error =
      'SMTP email service is not configured. Set SMTP_USER and SMTP_PASS (16-char Gmail App Password) in server environment variables.';
    await logEmailAudit(options.supabaseOverride, {
      to_email: toEmail,
      from_email: fromEmail,
      subject,
      category: options.category,
      source: options.source,
      status: 'failed',
      message_id: null,
      error_message: error,
      triggered_by: options.triggeredBy || null,
      metadata: options.metadata || {},
    });
    return { ok: false, configured: false, messageId: null, fromEmail, toEmail, error };
  }

  const factory = options.createTransportFn || nodemailer.createTransport;
  const transporter = factory({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    pool: false,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });

  try {
    const rawHtml = typeof options.html === 'string' ? options.html.trim() : '';
    const rawText = typeof options.text === 'string' ? options.text.trim() : '';
    const finalHtml = rawHtml || (rawText ? plainTextToHtml(rawText, subject) : '');
    const finalText = rawText || (rawHtml ? htmlToPlainText(rawHtml) : '');
    const resolvedReplyTo = isValidEmailAddress(replyTo)
      ? replyTo
      : isValidEmailAddress(cfg.supportEmail)
      ? cfg.supportEmail
      : cfg.user;

    const info = await transporter.sendMail({
      from: `"${cfg.fromName.replace(/"/g, '')}" <${cfg.user}>`,
      to: toEmail,
      replyTo: resolvedReplyTo,
      subject,
      text: finalText,
      html: finalHtml,
    });
    const messageId = info?.messageId ? String(info.messageId) : null;

    await logEmailAudit(options.supabaseOverride, {
      to_email: toEmail,
      from_email: cfg.user,
      subject,
      category: options.category,
      source: options.source,
      status: 'sent',
      message_id: messageId,
      error_message: null,
      triggered_by: options.triggeredBy || null,
      metadata: options.metadata || {},
    });

    return {
      ok: true,
      configured: true,
      messageId,
      fromEmail: cfg.user,
      toEmail,
    };
  } catch (err: any) {
    const errorMessage = String(err?.message || 'SMTP delivery failed.');
    await logEmailAudit(options.supabaseOverride, {
      to_email: toEmail,
      from_email: cfg.user,
      subject,
      category: options.category,
      source: options.source,
      status: 'failed',
      message_id: null,
      error_message: errorMessage,
      triggered_by: options.triggeredBy || null,
      metadata: options.metadata || {},
    });
    return {
      ok: false,
      configured: true,
      messageId: null,
      fromEmail: cfg.user,
      toEmail,
      error: errorMessage,
    };
  } finally {
    try {
      transporter.close();
    } catch {
      // Never fail response on socket teardown
    }
  }
}

export async function getEmailActivityStatus(
  supabaseOverride?: any,
  recentLimit: number = 15
): Promise<EmailActivityStatus> {
  const cfg = getSmtpConfig();
  const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(recentLimit) || 15)));
  const startOfDayIso = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())
  ).toISOString();

  let sentToday = 0;
  let failedToday = 0;
  let recentLogs: EmailLogEntry[] = [];

  try {
    const sb = supabaseOverride ?? getSupabaseAdmin();
    if (sb) {
      const { data: rows, error } = await sb
        .from('email_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (!error && Array.isArray(rows)) {
        const sorted = [...rows].sort((a, b) =>
          String(b?.created_at || '').localeCompare(String(a?.created_at || ''))
        );
        recentLogs = sorted.slice(0, safeLimit).map((r: any) => ({
          id: String(r.id || ''),
          to_email: String(r.to_email || ''),
          from_email: String(r.from_email || cfg.user),
          subject: String(r.subject || ''),
          category: String(r.category || 'general'),
          source: String(r.source || 'server'),
          status: r.status === 'sent' ? 'sent' : 'failed',
          message_id: r.message_id ? String(r.message_id) : null,
          error_message: r.error_message ? String(r.error_message) : null,
          triggered_by: r.triggered_by ? String(r.triggered_by) : null,
          metadata: r.metadata && typeof r.metadata === 'object' ? r.metadata : {},
          created_at: String(r.created_at || ''),
        }));

        const startMs = Date.parse(startOfDayIso);
        for (const r of sorted) {
          const ts = Date.parse(String(r?.created_at || ''));
          if (!Number.isFinite(ts) || ts < startMs) continue;
          if (r.status === 'sent') sentToday += 1;
          else if (r.status === 'failed') failedToday += 1;
        }
      }
    }
  } catch (err: any) {
    console.warn('[Mailer] Unable to read email_logs status:', err?.message || err);
  }

  return {
    configured: cfg.configured,
    senderEmail: cfg.user || DEFAULT_SMTP_USER,
    fromName: cfg.fromName,
    host: cfg.host,
    port: cfg.port,
    sentToday,
    failedToday,
    dailySoftLimit: DAILY_EMAIL_SOFT_LIMIT,
    gmailDailyLimit: GMAIL_DAILY_LIMIT,
    recentLogs,
  };
}
