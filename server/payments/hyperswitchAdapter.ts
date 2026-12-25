import crypto from 'node:crypto';
import { verifyHmacSignature } from './hmac.js';
import {
  getHeaderValue,
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentAdapter,
  WebhookVerificationResult,
} from './types.js';

function resolveHyperswitchBaseUrl(): string {
  const raw = String(process.env.HYPERSWITCH_BASE_URL || 'https://sandbox.hyperswitch.io')
    .trim()
    .replace(/\/+$/, '');
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw Object.assign(new Error('HYPERSWITCH_BASE_URL must use http or https.'), { status: 503 });
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

export class HyperswitchAdapter implements PaymentAdapter {
  readonly provider = 'hyperswitch' as const;

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const apiKey = String(process.env.HYPERSWITCH_API_KEY || '').trim();
    if (!apiKey) {
      throw Object.assign(new Error('HYPERSWITCH_API_KEY is not configured.'), { status: 503 });
    }

    const baseUrl = resolveHyperswitchBaseUrl();
    const amountMinor = Math.round(input.amountInr * 100);

    const res = await fetch(`${baseUrl}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        amount: amountMinor,
        currency: 'INR',
        confirm: false,
        email: input.customer.email,
        name: input.customer.name,
        phone: input.customer.phone,
        return_url: input.returnUrl,
        description: `CraftoLearn Order ${input.orderId}`,
        metadata: {
          order_id: input.orderId,
          session_id: input.sessionId,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw Object.assign(
        new Error(`Hyperswitch payment creation failed (${res.status}): ${errText.slice(0, 200)}`),
        { status: 502 }
      );
    }

    const data = (await res.json()) as Record<string, any>;
    const redirectUrl = data?.next_action?.redirect_to_url;
    const checkoutUrl =
      typeof redirectUrl === 'string' && /^https?:\/\//i.test(redirectUrl)
        ? redirectUrl
        : `/pay/${input.sessionId}`;

    return {
      gatewayOrderId: String(data.payment_id || input.sessionId),
      checkoutUrl,
      clientPayload: {
        provider: 'hyperswitch',
        paymentId: data.payment_id,
        clientSecret: data.client_secret,
      },
    };
  }

  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult {
    const secret = String(
      process.env.HYPERSWITCH_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || ''
    ).trim();
    if (!secret) {
      return {
        valid: false,
        eventId: '',
        eventType: 'payment.failed',
        orderId: '',
        gatewayPaymentId: '',
        reason: 'HYPERSWITCH_WEBHOOK_SECRET is not configured.',
      };
    }

    const ts = getHeaderValue(headers, 'x-webhook-timestamp');
    const sig512 = getHeaderValue(headers, 'x-webhook-signature-512');
    const sig256 = getHeaderValue(headers, 'x-webhook-signature');

    if (ts && sig256) {
      const check = verifyHmacSignature({ rawBody, timestamp: ts, signature: sig256, secret });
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
    } else if (sig512) {
      const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
      const expectedBuf = Buffer.from(expected, 'hex');
      const providedBuf = Buffer.from(sig512.trim().toLowerCase(), 'hex');
      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        return {
          valid: false,
          eventId: '',
          eventType: 'payment.failed',
          orderId: '',
          gatewayPaymentId: '',
          reason: 'Invalid Hyperswitch webhook signature.',
        };
      }
    } else {
      return {
        valid: false,
        eventId: '',
        eventType: 'payment.failed',
        orderId: '',
        gatewayPaymentId: '',
        reason: 'Missing Hyperswitch webhook signature header.',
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

    const content = payload?.content?.object || payload?.object || payload;
    const rawType = String(payload?.event_type || '').toLowerCase();
    const isSucceeded = rawType === 'payment_succeeded' || rawType === 'payment.succeeded';

    return {
      valid: true,
      eventId: String(payload?.event_id || '').trim(),
      eventType: isSucceeded ? 'payment.succeeded' : 'payment.failed',
      orderId: String(content?.metadata?.order_id || payload?.order_id || '').trim(),
      sessionId: content?.metadata?.session_id ? String(content.metadata.session_id).trim() : undefined,
      gatewayPaymentId: String(content?.payment_id || payload?.payment_id || '').trim(),
      reason: content?.error_message || payload?.reason || undefined,
    };
  }
}
