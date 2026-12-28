import { requireSupabaseAdmin, getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { grantKitEntitlementsForOrder } from '../lib/entitlements.js';
import { notifyOrderPaymentConfirmed } from '../lib/notifications.js';
import { getPaymentAdapter, PaymentAdapter, PaymentProviderName, WebhookVerificationResult } from './index.js';

export interface UnifiedWebhookResult {
  status: number;
  body: Record<string, unknown>;
}

export interface UnifiedWebhookHooks {
  seenEventIds?: Set<string>;
  adapter?: PaymentAdapter;
  onFinalizePaidOrder?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    gatewayPaymentId: string;
    utrNumber?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
  onMarkPaymentFailed?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    reason?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '').trim());
}

export async function processPaymentWebhook(
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>,
  hooks: UnifiedWebhookHooks = {}
): Promise<UnifiedWebhookResult> {
  const adapter = hooks.adapter || getPaymentAdapter();
  const verification: WebhookVerificationResult = adapter.verifyWebhook(rawBody, headers);

  if (!verification.valid) {
    return {
      status: 401,
      body: { ok: false, error: verification.reason || 'Invalid webhook signature.' },
    };
  }

  const eventId = String(verification.eventId || '').trim();
  if (!eventId) {
    return {
      status: 400,
      body: { ok: false, error: 'Webhook payload missing event_id.' },
    };
  }

  const seenSet = hooks.seenEventIds;
  if (seenSet && seenSet.has(eventId)) {
    return {
      status: 200,
      body: { ok: true, duplicate: true, eventId },
    };
  }

  const isInjectedTestMode = Boolean(hooks.onFinalizePaidOrder || hooks.onMarkPaymentFailed);
  let parsedPayload: Record<string, unknown> = {};
  try {
    parsedPayload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    parsedPayload = {};
  }

  if (!isInjectedTestMode) {
    const supabaseCheck = getSupabaseAdmin();
    if (supabaseCheck) {
      const { data: existingEvent } = await supabaseCheck
        .from('webhook_events')
        .select('event_id')
        .eq('event_id', eventId)
        .maybeSingle();
      if (existingEvent) {
        seenSet?.add(eventId);
        return {
          status: 200,
          body: { ok: true, duplicate: true, eventId },
        };
      }
    }
  }

  const orderId = String(verification.orderId || '').trim();
  const sessionId =
    verification.sessionId && isValidUuid(verification.sessionId) ? verification.sessionId : undefined;

  if (!orderId) {
    return {
      status: 400,
      body: { ok: false, error: 'Webhook payload missing order_id.' },
    };
  }

  if (!isInjectedTestMode) {
    const supabase = requireSupabaseAdmin();
    const { error: insertErr } = await supabase.from('webhook_events').insert({
      event_id: eventId,
      provider: adapter.provider,
      event_type: verification.eventType,
      order_id: orderId,
      session_id: sessionId || null,
      payload: parsedPayload,
    });

    if (insertErr) {
      // Unique violation means a concurrent duplicate delivery won the race
      if ((insertErr as any)?.code === '23505') {
        seenSet?.add(eventId);
        return {
          status: 200,
          body: { ok: true, duplicate: true, eventId },
        };
      }
      throw insertErr;
    }

    if (verification.eventType === 'payment.succeeded') {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('finalize_paid_order', {
        p_order_id: orderId,
        p_session_id: sessionId || null,
        p_provider: adapter.provider,
        p_gateway_payment_id: verification.gatewayPaymentId || null,
        p_utr_number: verification.utrNumber || null,
      });
      if (rpcErr) throw rpcErr;
      seenSet?.add(eventId);
      void grantKitEntitlementsForOrder(supabase, orderId).catch((err) => {
        console.warn('[Webhook] kit entitlement grant failed:', orderId, err?.message || err);
      });
      void notifyOrderPaymentConfirmed(orderId);
      return {
        status: 200,
        body: {
          ok: true,
          eventId,
          eventType: verification.eventType,
          orderId,
          result: rpcRes || null,
        },
      };
    }

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('mark_payment_failed', {
      p_order_id: orderId,
      p_session_id: sessionId || null,
      p_provider: adapter.provider,
      p_reason: verification.reason || null,
    });
    if (rpcErr) throw rpcErr;
    seenSet?.add(eventId);
    return {
      status: 200,
      body: {
        ok: true,
        eventId,
        eventType: verification.eventType,
        orderId,
        result: rpcRes || null,
      },
    };
  }

  // Test hook execution path (still verifies real HMAC signature, replay window & idempotency)
  seenSet?.add(eventId);
  if (verification.eventType === 'payment.succeeded') {
    const result = await hooks.onFinalizePaidOrder?.({
      orderId,
      sessionId,
      provider: adapter.provider,
      gatewayPaymentId: verification.gatewayPaymentId,
      utrNumber: verification.utrNumber,
      eventId,
    });
    return {
      status: 200,
      body: {
        ok: true,
        eventId,
        eventType: verification.eventType,
        orderId,
        result: result || null,
      },
    };
  }

  const result = await hooks.onMarkPaymentFailed?.({
    orderId,
    sessionId,
    provider: adapter.provider,
    reason: verification.reason,
    eventId,
  });
  return {
    status: 200,
    body: {
      ok: true,
      eventId,
      eventType: verification.eventType,
      orderId,
      result: result || null,
    },
  };
}
