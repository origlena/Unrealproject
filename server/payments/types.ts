export type PaymentProviderName = 'mock' | 'custom_gateway' | 'razorpay' | 'hyperswitch';

export interface InitiatePaymentInput {
  sessionId: string;
  orderId: string;
  amountInr: number;
  customer: {
    name?: string;
    email?: string;
    phone?: string;
  };
  returnUrl: string;
  webhookUrl: string;
}

export interface InitiatePaymentResult {
  gatewayOrderId: string;
  checkoutUrl?: string;
  upiIntent?: string;
  clientPayload?: Record<string, unknown>;
}

export interface WebhookVerificationResult {
  valid: boolean;
  eventId: string;
  eventType: 'payment.succeeded' | 'payment.failed';
  orderId: string;
  sessionId?: string;
  gatewayPaymentId: string;
  utrNumber?: string;
  reason?: string;
}

export interface PaymentAdapter {
  readonly provider: PaymentProviderName;
  initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult;
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [key, val] of Object.entries(headers || {})) {
    if (key.toLowerCase() === lower) {
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}
