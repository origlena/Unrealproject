import crypto from 'node:crypto';
import { getMockWebhookSecret, signPayload, verifyHmacSignature } from './hmac.js';
import {
  getHeaderValue,
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentAdapter,
  WebhookVerificationResult,
} from './types.js';
function isValidUpiVpa(vpa: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(String(vpa || '').trim());
}

function buildUpiPaymentUri(params: {
  merchantVpa: string;
  merchantName?: string;
  orderCode: string;
  payableAmountPaise: number;
}): string {
  const vpa = String(params.merchantVpa || '').trim();
  const name = String(params.merchantName || 'CraftoLearn').trim() || 'CraftoLearn';
  const orderCode = String(params.orderCode || '').trim();
  const amount = (params.payableAmountPaise / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: vpa,
    pn: name,
    tr: orderCode,
    tn: `Order ${orderCode}`,
    am: amount,
    cu: 'INR',
  });
  return `upi://pay?${query.toString()}`;
}

export function buildSignedMockWebhook(params: {
  orderId: string;
  sessionId: string;
  outcome: 'succeeded' | 'failed';
  gatewayPaymentId?: string;
  utrNumber?: string;
  reason?: string;
  eventId?: string;
  timestampSeconds?: number;
  secret?: string;
}): {
  rawBody: Buffer;
  headers: Record<string, string>;
} {
  const eventId = params.eventId || `mock_evt_${crypto.randomBytes(8).toString('hex')}`;
  const ts = String(params.timestampSeconds ?? Math.floor(Date.now() / 1000));
  const payload = {
    event_id: eventId,
    event_type: params.outcome === 'succeeded' ? 'payment.succeeded' : 'payment.failed',
    order_id: params.orderId,
    session_id: params.sessionId,
    gateway_payment_id: params.gatewayPaymentId || `MOCK-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    utr_number:
      params.outcome === 'succeeded'
        ? params.utrNumber || `MOCKUTR${Math.floor(100000000000 + Math.random() * 899999999999)}`
        : undefined,
    reason: params.outcome === 'failed' ? params.reason || 'Simulated bank decline (sandbox test).' : undefined,
  };
  const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = signPayload(rawBody, ts, params.secret || getMockWebhookSecret());

  return {
    rawBody,
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': ts,
      'x-webhook-signature': signature,
    },
  };
}

export class MockPaymentAdapter implements PaymentAdapter {
  readonly provider = 'mock' as const;

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const gatewayOrderId = `MOCK-ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const merchantVpa = String(process.env.MERCHANT_UPI_VPA || '').trim();
    const upiIntent = isValidUpiVpa(merchantVpa)
      ? buildUpiPaymentUri({
          merchantVpa,
          merchantName: process.env.MERCHANT_NAME || 'CraftoLearn',
          orderCode: input.orderId,
          payableAmountPaise: Math.round(input.amountInr * 100),
        })
      : undefined;

    return {
      gatewayOrderId,
      checkoutUrl: `/pay/${input.sessionId}`,
      upiIntent,
      clientPayload: {
        sandbox: true,
        provider: 'mock',
        gatewayOrderId,
      },
    };
  }

  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult {
    const signature = getHeaderValue(headers, 'x-webhook-signature');
    const timestamp = getHeaderValue(headers, 'x-webhook-timestamp');
    const check = verifyHmacSignature({
      rawBody,
      timestamp,
      signature,
      secret: getMockWebhookSecret(),
    });

    if (!check.valid) {
      return {
        valid: false,
        eventId: '',
        eventType: 'payment.failed',
        orderId: '',
        gatewayPaymentId: '',
        reason: check.reason,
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

    const eventType =
      payload?.event_type === 'payment.succeeded' ? 'payment.succeeded' : 'payment.failed';

    return {
      valid: true,
      eventId: String(payload?.event_id || '').trim(),
      eventType,
      orderId: String(payload?.order_id || '').trim(),
      sessionId: payload?.session_id ? String(payload.session_id).trim() : undefined,
      gatewayPaymentId: String(payload?.gateway_payment_id || '').trim(),
      utrNumber: payload?.utr_number ? String(payload.utr_number).trim() : undefined,
      reason: payload?.reason ? String(payload.reason).trim() : undefined,
    };
  }
}
