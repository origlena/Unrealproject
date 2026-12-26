import { signPayload, verifyHmacSignature, WEBHOOK_REPLAY_TOLERANCE_SECONDS } from './hmac.js';

export const UPI_BRIDGE_TIMESTAMP_HEADER = 'x-bridge-timestamp';
export const UPI_BRIDGE_SIGNATURE_HEADER = 'x-bridge-signature';

export function formatPaiseInr(paise: number): string {
  const safe = Math.trunc(Number(paise));
  if (!Number.isFinite(safe) || safe < 0) return '0.00';
  const rupees = Math.floor(safe / 100);
  const rem = safe % 100;
  return `${rupees}.${String(rem).padStart(2, '0')}`;
}

export function parseAmountToPaise(input: {
  amount_paise?: unknown;
  amountPaise?: unknown;
  amount_inr?: unknown;
  amountInr?: unknown;
}): number | null {
  const explicitPaise = input.amount_paise ?? input.amountPaise;
  if (explicitPaise !== undefined && explicitPaise !== null && explicitPaise !== '') {
    if (typeof explicitPaise === 'number') {
      if (Number.isInteger(explicitPaise) && explicitPaise > 0) return explicitPaise;
      return null;
    }
    if (typeof explicitPaise === 'string') {
      const cleaned = explicitPaise.trim();
      if (/^\d+$/.test(cleaned)) {
        const parsed = Number(cleaned);
        if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
      }
      return null;
    }
    return null;
  }

  const rawInr = input.amount_inr ?? input.amountInr;
  if (rawInr === undefined || rawInr === null || rawInr === '') return null;

  const str = String(rawInr)
    .replace(/[₹,\s]/g, '')
    .trim();

  if (!/^\d+(\.\d{1,2})?$/.test(str)) return null;

  const [rupeePart, paisePart = ''] = str.split('.');
  const rupees = Number(rupeePart);
  const paise = Number(paisePart.padEnd(2, '0'));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return null;

  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  return total;
}

export function isValidUtr(utr: unknown): boolean {
  if (typeof utr !== 'string') return false;
  return /^\d{12}$/.test(utr.trim());
}

export function sanitizeOptionalUtr(utr: unknown): string | null {
  if (typeof utr !== 'string') return null;
  const trimmed = utr.trim();
  if (!trimmed) return null;
  return trimmed;
}

export function getMerchantUpiVpa(raw: unknown = process.env.MERCHANT_UPI_VPA): string {
  const trimmed = String(raw ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function isValidUpiVpa(vpa: unknown): boolean {
  if (typeof vpa !== 'string') return false;
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/.test(vpa.trim());
}

export function getUpiHealthInfo(raw: unknown = process.env.MERCHANT_UPI_VPA): {
  upiConfigured: boolean;
  upiConfigIssue: 'missing' | 'invalid_format' | null;
} {
  const vpa = getMerchantUpiVpa(raw);
  if (!vpa) {
    return { upiConfigured: false, upiConfigIssue: 'missing' };
  }
  if (!isValidUpiVpa(vpa)) {
    return { upiConfigured: false, upiConfigIssue: 'invalid_format' };
  }
  return { upiConfigured: true, upiConfigIssue: null };
}

export function buildLockedUpiIntent(params: {
  vpa: string;
  merchantName: string;
  orderId: string;
  lockedAmountPaise: number;
}): string {
  const cleanVpa = params.vpa.trim();
  const cleanName = (params.merchantName || 'CraftoLearn').trim();
  const formattedAmount = formatPaiseInr(params.lockedAmountPaise);
  const cleanNote = `Order ${params.orderId}`.replace(/[^a-zA-Z0-9 _-]/g, '');

  return `upi://pay?pa=${encodeURIComponent(cleanVpa)}&pn=${encodeURIComponent(
    cleanName
  )}&am=${encodeURIComponent(formattedAmount)}&cu=INR&tn=${encodeURIComponent(cleanNote)}`;
}

export function signUpiBridgeWebhook(params: {
  rawBody: string | Buffer;
  secret: string;
  timestampSeconds?: number;
}): { rawBody: Buffer; headers: Record<string, string>; timestamp: string; signature: string } {
  const buf = Buffer.isBuffer(params.rawBody)
    ? params.rawBody
    : Buffer.from(String(params.rawBody), 'utf8');
  const timestamp = String(params.timestampSeconds ?? Math.floor(Date.now() / 1000));
  const signature = signPayload(buf, timestamp, params.secret);
  return {
    rawBody: buf,
    timestamp,
    signature,
    headers: {
      'Content-Type': 'application/json',
      'X-Bridge-Timestamp': timestamp,
      'X-Bridge-Signature': signature,
    },
  };
}

function readHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return String(raw[0] || '').trim();
  return String(raw || '').trim();
}

export function verifyUpiBridgeWebhook(
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>,
  secret: string,
  options?: { maxAgeSeconds?: number; nowMs?: number }
): { valid: boolean; reason?: string; timestamp?: string } {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { valid: false, reason: 'UPI_BRIDGE_SECRET is not configured on the server.' };
  }

  const timestamp = readHeaderValue(headers, UPI_BRIDGE_TIMESTAMP_HEADER);
  const signature = readHeaderValue(headers, UPI_BRIDGE_SIGNATURE_HEADER);

  if (!timestamp) {
    return { valid: false, reason: 'Missing X-Bridge-Timestamp header.' };
  }
  if (!signature) {
    return { valid: false, reason: 'Missing X-Bridge-Signature header.' };
  }

  const result = verifyHmacSignature({
    rawBody,
    timestamp,
    signature,
    secret: cleanSecret,
    maxAgeSeconds: options?.maxAgeSeconds ?? WEBHOOK_REPLAY_TOLERANCE_SECONDS,
    nowMs: options?.nowMs,
  });

  if (!result.valid) {
    return { valid: false, reason: result.reason || 'Invalid bridge webhook signature.' };
  }

  return { valid: true, timestamp };
}

export interface ParsedUpiBridgePayload {
  amountPaise: number;
  utrNumber: string | null;
  senderName: string | null;
  senderVpa: string | null;
  sourceApp: string | null;
  rawPayload: Record<string, unknown>;
}

export function parseUpiBridgePayload(rawBody: Buffer): {
  ok: true;
  data: ParsedUpiBridgePayload;
} | {
  ok: false;
  error: string;
} {
  let json: any;
  try {
    json = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { ok: false, error: 'Invalid JSON payload.' };
  }

  if (!json || typeof json !== 'object') {
    return { ok: false, error: 'Webhook payload must be a JSON object.' };
  }

  const amountPaise = parseAmountToPaise({
    amount_paise: json.amount_paise,
    amountPaise: json.amountPaise,
    amount_inr: json.amount_inr,
    amountInr: json.amountInr,
  });

  if (!amountPaise) {
    return {
      ok: false,
      error: 'A valid positive amount_paise (integer) or amount_inr (up to 2 decimals) is required.',
    };
  }

  const rawUtrCandidate =
    json.utr_number !== undefined && json.utr_number !== null && String(json.utr_number).trim() !== ''
      ? json.utr_number
      : json.utrNumber !== undefined && json.utrNumber !== null && String(json.utrNumber).trim() !== ''
        ? json.utrNumber
        : json.utr;

  let utrNumber: string | null = null;
  if (rawUtrCandidate !== undefined && rawUtrCandidate !== null) {
    if (typeof rawUtrCandidate !== 'string') {
      return { ok: false, error: 'If provided, utr_number must be a 12-digit numeric string.' };
    }
    const trimmedUtr = sanitizeOptionalUtr(rawUtrCandidate);
    if (trimmedUtr !== null) {
      if (!isValidUtr(trimmedUtr)) {
        return { ok: false, error: 'If provided, utr_number must be a 12-digit numeric string.' };
      }
      utrNumber = trimmedUtr;
    }
  }

  return {
    ok: true,
    data: {
      amountPaise,
      utrNumber,
      senderName:
        typeof (json.sender_name ?? json.senderName) === 'string'
          ? String(json.sender_name ?? json.senderName).trim().slice(0, 120) || null
          : null,
      senderVpa:
        typeof (json.sender_vpa ?? json.senderVpa) === 'string'
          ? String(json.sender_vpa ?? json.senderVpa).trim().slice(0, 120) || null
          : null,
      sourceApp:
        typeof (json.source_app ?? json.sourceApp) === 'string'
          ? String(json.source_app ?? json.sourceApp).trim().slice(0, 80) || null
          : null,
      rawPayload: json,
    },
  };
}
