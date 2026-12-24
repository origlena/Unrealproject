import crypto from 'node:crypto';
import Razorpay from 'razorpay';

let cachedRazorpay: Razorpay | null = null;
let cachedCredentialKey = '';

export function getRazorpayKeyId(): string {
  return (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
}

export function getRazorpayKeySecret(): string {
  return (process.env.RAZORPAY_KEY_SECRET || '').trim();
}

export function getRazorpayWebhookSecret(): string {
  return (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
}

export function isRazorpayConfigured(): boolean {
  return Boolean(getRazorpayKeyId() && getRazorpayKeySecret());
}

export function getRazorpayClient(): Razorpay {
  const key_id = getRazorpayKeyId();
  const key_secret = getRazorpayKeySecret();
  if (!key_id || !key_secret) {
    throw new Error('Razorpay payment gateway is not configured on the server.');
  }
  const fingerprint = `${key_id}:${key_secret.slice(0, 6)}:${key_secret.length}`;
  if (!cachedRazorpay || cachedCredentialKey !== fingerprint) {
    cachedRazorpay = new Razorpay({ key_id, key_secret });
    cachedCredentialKey = fingerprint;
  }
  return cachedRazorpay;
}

function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  if (!expectedHex || !actualHex) return false;
  const a = Buffer.from(expectedHex.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(actualHex.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function computeCheckoutSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret?: string;
}): boolean {
  const secret = params.keySecret ?? getRazorpayKeySecret();
  if (!secret || !params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature) {
    return false;
  }
  const expected = computeCheckoutSignature(
    params.razorpayOrderId,
    params.razorpayPaymentId,
    secret
  );
  return timingSafeHexEqual(expected, params.razorpaySignature);
}

export function computeWebhookSignature(rawBody: Buffer | string, webhookSecret: string): string {
  return crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string;
  webhookSecret?: string;
}): boolean {
  const secret = params.webhookSecret ?? getRazorpayWebhookSecret();
  if (!secret || !params.signatureHeader) {
    return false;
  }
  const expected = computeWebhookSignature(params.rawBody, secret);
  return timingSafeHexEqual(expected, params.signatureHeader);
}
