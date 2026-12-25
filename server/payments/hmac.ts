import crypto from 'node:crypto';

export const WEBHOOK_REPLAY_TOLERANCE_SECONDS = 300; // 5 minutes

// Ephemeral per-process fallback used ONLY for local sandbox mock webhooks when WEBHOOK_SECRET is unset
const EPHEMERAL_MOCK_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');

export function getMockWebhookSecret(): string {
  const configured = String(process.env.WEBHOOK_SECRET || '').trim();
  return configured || EPHEMERAL_MOCK_WEBHOOK_SECRET;
}

export function signPayload(rawBody: string | Buffer, timestamp: string, secret: string): string {
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${bodyStr}`)
    .digest('hex');
}

export function verifyHmacSignature(params: {
  rawBody: string | Buffer;
  timestamp: string;
  signature: string;
  secret: string;
  maxAgeSeconds?: number;
  nowMs?: number;
}): { valid: boolean; reason?: string } {
  const secret = String(params.secret || '').trim();
  if (!secret) {
    return { valid: false, reason: 'Webhook secret is not configured.' };
  }

  const tsRaw = String(params.timestamp || '').trim();
  if (!tsRaw || !/^\d+$/.test(tsRaw)) {
    return { valid: false, reason: 'Missing or invalid X-Webhook-Timestamp header.' };
  }

  const tsNumeric = Number(tsRaw);
  // Support both unix seconds (10 digits) and unix milliseconds (13 digits)
  const tsSeconds = tsNumeric > 1e12 ? Math.floor(tsNumeric / 1000) : tsNumeric;
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const maxAge = params.maxAgeSeconds ?? WEBHOOK_REPLAY_TOLERANCE_SECONDS;

  if (Math.abs(nowSeconds - tsSeconds) > maxAge) {
    return { valid: false, reason: 'Webhook timestamp outside allowed 5-minute replay window.' };
  }

  let provided = String(params.signature || '').trim();
  if (provided.toLowerCase().startsWith('sha256=')) {
    provided = provided.slice(7).trim();
  }
  if (!provided || !/^[a-fA-F0-9]+$/.test(provided)) {
    return { valid: false, reason: 'Missing or malformed X-Webhook-Signature header.' };
  }

  const expected = signPayload(params.rawBody, tsRaw, secret);
  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(provided.toLowerCase(), 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Webhook signature length mismatch.' };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature.' };
  }

  return { valid: true };
}
