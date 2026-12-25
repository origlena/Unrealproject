import { apiRequest } from '../lib/api';

export const paymentService = {
  // --- Legacy Pluggable Payment Gateway Layer ---
  async initiatePayment(orderId: string): Promise<PaymentSessionPayload> {
    return apiRequest<PaymentSessionPayload>('/api/payments/initiate', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ orderId }),
    });
  },

  async getPaymentStatus(sessionId: string): Promise<PaymentSessionStatusResponse> {
    return apiRequest<PaymentSessionStatusResponse>(
      `/api/payments/status/${encodeURIComponent(sessionId)}`,
      {
        method: 'GET',
        authRequired: true,
      }
    );
  },

  async triggerMockWebhook(
    sessionId: string,
    outcome: 'succeeded' | 'failed'
  ): Promise<{ ok: boolean; duplicate?: boolean; eventId?: string; eventType?: string }> {
    return apiRequest('/api/payments/mock-webhook', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ sessionId, outcome }),
    });
  },

  // --- Self-Hosted Unique-Paise Lock UPI Gateway ---
  async initiateUpiPayment(orderId: string): Promise<UpiSessionPayload> {
    return apiRequest<UpiSessionPayload>('/api/payments/upi/initiate', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ orderId }),
    });
  },

  async getUpiPaymentStatus(sessionId: string): Promise<UpiSessionStatusResponse> {
    return apiRequest<UpiSessionStatusResponse>(
      `/api/payments/upi/status/${encodeURIComponent(sessionId)}`,
      {
        method: 'GET',
        authRequired: true,
      }
    );
  },

  async submitUpiUtr(sessionId: string, utrNumber: string): Promise<SubmitUtrResponse> {
    return apiRequest<SubmitUtrResponse>('/api/payments/upi/submit-utr', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ sessionId, utrNumber: utrNumber.trim() }),
    });
  },

  async simulateUpiBridge(
    sessionId: string
  ): Promise<{ ok: boolean; matched?: boolean; order_id?: string; utr_number?: string }> {
    return apiRequest('/api/payments/upi/simulate-bridge', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ sessionId }),
    });
  },

  async getAdminUpiReviewQueue(): Promise<AdminUpiReviewQueueResponse> {
    return apiRequest<AdminUpiReviewQueueResponse>('/api/admin/upi/review-queue', {
      method: 'GET',
      authRequired: true,
    });
  },

  async resolveAdminUpiUtr(
    sessionId: string,
    action: 'approve' | 'reject',
    note?: string
  ): Promise<{ ok: boolean; status: string; orderId: string; sessionId: string }> {
    return apiRequest('/api/admin/upi/resolve', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ sessionId, action, note }),
    });
  },
};

export type PaymentProviderName = 'mock' | 'custom_gateway' | 'razorpay' | 'hyperswitch';
export type PaymentSessionStatus = 'created' | 'pending' | 'succeeded' | 'failed' | 'expired';
export type UpiSessionStatus = 'pending' | 'paid' | 'expired' | 'manual_review' | 'rejected';

export interface PaymentSessionItem {
  item_type?: string;
  itemType?: string;
  product_id?: string;
  productId?: string;
  project_slug?: string | null;
  title?: string;
  name?: string;
  unit_price_inr?: number;
  unitPrice?: number;
  price?: number;
  quantity?: number;
}

export interface PaymentSessionPayload {
  sessionId: string;
  orderId: string;
  provider: PaymentProviderName;
  amountInr: number;
  status: PaymentSessionStatus;
  gatewayOrderId?: string | null;
  checkoutUrl?: string | null;
  upiIntent?: string | null;
  clientPayload?: Record<string, any>;
  expiresAt: string;
  items?: PaymentSessionItem[];
}

export interface PaymentSessionStatusResponse extends PaymentSessionPayload {
  paymentStatus: string;
  redirectUrl: string | null;
  failureReason: string | null;
}

export interface UpiSessionPayload {
  sessionId: string;
  orderId: string;
  baseAmountPaise: number;
  paiseOffset: number;
  lockedAmountPaise: number;
  formattedAmount: string;
  upiVpa: string;
  merchantName: string;
  upiIntent: string;
  status: UpiSessionStatus;
  expiresAt: string;
  reused?: boolean;
}

export interface UpiSessionStatusResponse extends UpiSessionPayload {
  paymentStatus: string;
  utrNumber: string | null;
  matchedVia: string | null;
  adminNote: string | null;
  paidAt: string | null;
  items?: PaymentSessionItem[];
  redirectUrl: string | null;
  simulatorEnabled?: boolean;
}

export interface SubmitUtrResponse {
  ok: boolean;
  status: UpiSessionStatus;
  autoMatched: boolean;
  alreadyPaid?: boolean;
  sessionId: string;
  orderId: string;
  utrNumber: string;
  redirectUrl: string | null;
}

export interface UpiCreditHint {
  id: string;
  amountPaise: number;
  formattedAmount: string;
  utrNumber: string | null;
  senderName: string | null;
  senderVpa: string | null;
  sourceApp: string | null;
  receivedAt: string;
  exactAmountMatch?: boolean;
  exactUtrMatch?: boolean;
}

export interface AdminUpiReviewItem {
  sessionId: string;
  orderId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  lockedAmountPaise: number;
  formattedAmount: string;
  utrNumber: string;
  status: UpiSessionStatus;
  submittedAt: string;
  expiresAt: string;
  matchingCreditHints: UpiCreditHint[];
}

export interface AdminUpiReviewQueueResponse {
  queue: AdminUpiReviewItem[];
  unmatchedCredits: UpiCreditHint[];
}

export function isExternalCheckoutUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}
