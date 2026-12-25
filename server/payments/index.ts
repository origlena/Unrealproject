import { CustomGatewayAdapter } from './customGatewayAdapter.js';
import { HyperswitchAdapter } from './hyperswitchAdapter.js';
import { MockPaymentAdapter } from './mockAdapter.js';
import { RazorpayAdapter } from './razorpayAdapter.js';
import { PaymentAdapter, PaymentProviderName } from './types.js';

const VALID_PROVIDERS: ReadonlySet<PaymentProviderName> = new Set([
  'mock',
  'custom_gateway',
  'razorpay',
  'hyperswitch',
]);

export function getPaymentProviderName(): PaymentProviderName {
  const raw = String(process.env.PAYMENT_PROVIDER || 'mock').trim().toLowerCase() as PaymentProviderName;
  if (VALID_PROVIDERS.has(raw)) return raw;
  return 'mock';
}

export function getPaymentAdapter(provider?: PaymentProviderName): PaymentAdapter {
  const active = provider || getPaymentProviderName();
  switch (active) {
    case 'custom_gateway':
      return new CustomGatewayAdapter();
    case 'razorpay':
      return new RazorpayAdapter();
    case 'hyperswitch':
      return new HyperswitchAdapter();
    case 'mock':
    default:
      return new MockPaymentAdapter();
  }
}

export * from './types.js';
export { signPayload, verifyHmacSignature, getMockWebhookSecret, WEBHOOK_REPLAY_TOLERANCE_SECONDS } from './hmac.js';
export { buildSignedMockWebhook } from './mockAdapter.js';
