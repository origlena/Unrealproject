import { verifyHmacSignature } from './hmac.js';
import {
  getHeaderValue,
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentAdapter,
  WebhookVerificationResult,
} from './types.js';

function resolveCustomGatewayBaseUrl(): string {
  const raw = String(process.env.CUSTOM_GATEWAY_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    throw Object.assign(new Error('CUSTOM_GATEWAY_BASE_URL is not configured.'), { status: 503 });
  }
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw Object.assign(new Error('CUSTOM_GATEWAY_BASE_URL must use http or https.'), { status: 503 });
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

export class CustomGatewayAdapter implements PaymentAdapter {
  readonly provider = 'custom_gateway' as const;

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const baseUrl = resolveCustomGatewayBaseUrl();
    const apiKey = String(process.env.CUSTOM_GATEWAY_API_KEY || '').trim();
    if (!apiKey) {
      throw Object.assign(new Error('CUSTOM_GATEWAY_API_KEY is not configured.'), { status: 503 });
    }

    const res = await fetch(`${baseUrl}/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        session_id: input.sessionId,
        order_id: input.orderId,
        amount_inr: input.amountInr,
        currency: 'INR',
        customer: input.customer,
        return_url: input.returnUrl,
        webhook_url: input.webhookUrl,
        ...(process.env.MERCHANT_UPI_VPA ? { merchant_vpa: process.env.MERCHANT_UPI_VPA.trim() } : {}),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw Object.assign(
        new Error(`Custom gateway session creation failed (${res.status}): ${errText.slice(0, 200)}`),
        { status: 502 }
      );
    }

    const data = (await res.json()) as Record<string, any>;
    const checkoutUrl =
      typeof data.checkout_url === 'string' && /^https?:\/\//i.test(data.checkout_url)
        ? data.checkout_url
        : undefined;
    const upiIntent =
      typeof data.upi_intent === 'string' && data.upi_intent.startsWith('upi://')
        ? data.upi_intent
        : undefined;

    return {
      gatewayOrderId: String(data.gateway_order_id || data.order_id || data.id || input.sessionId),
      checkoutUrl: checkoutUrl || `/pay/${input.sessionId}`,
      upiIntent,
      clientPayload: {
        provider: 'custom_gateway',
        expiresAt: data.expires_at,
      },
    };
  }

  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult {
    const secret = String(
      process.env.CUSTOM_GATEWAY_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || ''
    ).trim();
    const signature = getHeaderValue(headers, 'x-webhook-signature');
    const timestamp = getHeaderValue(headers, 'x-webhook-timestamp');

    const check = verifyHmacSignature({ rawBody, timestamp, signature, secret });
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

    const rawType = String(payload?.event_type || payload?.event || '').toLowerCase();
    const isSucceeded = rawType === 'payment.succeeded' || rawType === 'payment.captured' || rawType === 'paid';

    return {
      valid: true,
      eventId: String(payload?.event_id || payload?.id || '').trim(),
      eventType: isSucceeded ? 'payment.succeeded' : 'payment.failed',
      orderId: String(payload?.order_id || '').trim(),
      sessionId: payload?.session_id ? String(payload.session_id).trim() : undefined,
      gatewayPaymentId: String(payload?.gateway_payment_id || payload?.payment_id || '').trim(),
      utrNumber: payload?.utr_number || payload?.utr ? String(payload.utr_number || payload.utr).trim() : undefined,
      reason: payload?.reason ? String(payload.reason).trim() : undefined,
    };
  }
}
