import { CustomGatewayAdapter } from './customGatewayAdapter';
import { HyperswitchAdapter } from './hyperswitchAdapter';
import { MockPaymentAdapter } from './mockAdapter';
import { RazorpayAdapter } from './razorpayAdapter';
import { PaymentAdapter, PaymentProviderName } from './types';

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

export * from './types';
export { signPayload, verifyHmacSignature, getMockWebhookSecret, WEBHOOK_REPLAY_TOLERANCE_SECONDS } from './hmac';
export { buildSignedMockWebhook } from './mockAdapter';
