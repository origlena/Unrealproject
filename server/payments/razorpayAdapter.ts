import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import {
  getHeaderValue,
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentAdapter,
  WebhookVerificationResult,
} from './types.js';

let cachedRazorpay: Razorpay | null = null;
let cachedCredentialKey = '';

export function getRazorpayKeyId(): string {
  return (process.env.RAZORPAY_KEY_ID || '').trim();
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

function getRazorpayClient(): Razorpay {
  const key_id = getRazorpayKeyId();
  const key_secret = getRazorpayKeySecret();
  if (!key_id || !key_secret) {
    throw Object.assign(new Error('Razorpay payment gateway is not configured.'), { status: 503 });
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

export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string;
  webhookSecret?: string;
}): boolean {
  const secret = params.webhookSecret ?? getRazorpayWebhookSecret();
  if (!secret || !params.signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(params.rawBody).digest('hex');
  return timingSafeHexEqual(expected, params.signatureHeader);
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
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, params.razorpaySignature);
}

export class RazorpayAdapter implements PaymentAdapter {
  readonly provider = 'razorpay' as const;

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    if (!isRazorpayConfigured()) {
      throw Object.assign(new Error('Razorpay payment gateway is not configured.'), { status: 503 });
    }

    const amountPaise = Math.round(input.amountInr * 100);
    const rzp = getRazorpayClient();
    const rzpOrder = await rzp.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: input.orderId,
      notes: {
        orderId: input.orderId,
        sessionId: input.sessionId,
      },
    });

    return {
      gatewayOrderId: rzpOrder.id,
      checkoutUrl: `/pay/${input.sessionId}`,
      clientPayload: {
        provider: 'razorpay',
        keyId: getRazorpayKeyId(),
        orderId: rzpOrder.id,
        amount: amountPaise,
        currency: 'INR',
      },
    };
  }

  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult {
    const signatureHeader = getHeaderValue(headers, 'x-razorpay-signature');
    const valid = verifyRazorpayWebhookSignature({ rawBody, signatureHeader });
    if (!valid) {
      return {
        valid: false,
        eventId: '',
        eventType: 'payment.failed',
        orderId: '',
        gatewayPaymentId: '',
        reason: 'Invalid X-Razorpay-Signature.',
      };
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return {
        valid: false,
        eventId: '',
        eventType: 'payment.failed',
        orderId: '',
        gatewayPaymentId: '',
        reason: 'Invalid JSON payload.',
      };
    }

    const paymentEntity = payload?.payload?.payment?.entity || {};
    const eventTypeRaw = String(payload?.event || '');
    const isSucceeded = eventTypeRaw === 'payment.captured' || eventTypeRaw === 'order.paid';

    return {
      valid: true,
      eventId: String(getHeaderValue(headers, 'x-razorpay-event-id') || payload?.event_id || '').trim(),
      eventType: isSucceeded ? 'payment.succeeded' : 'payment.failed',
      orderId: String(paymentEntity?.notes?.orderId || paymentEntity?.notes?.orderNumber || '').trim(),
      sessionId: paymentEntity?.notes?.sessionId ? String(paymentEntity.notes.sessionId).trim() : undefined,
      gatewayPaymentId: String(paymentEntity?.id || '').trim(),
      utrNumber: paymentEntity?.acquirer_data?.rrn || paymentEntity?.acquirer_data?.upi_transaction_id || undefined,
      reason: paymentEntity?.error_description || paymentEntity?.error_reason || undefined,
    };
  }
}
