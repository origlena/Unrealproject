import { apiRequest } from '../lib/api';

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export interface RazorpayOrderPayload {
  keyId: string;
  orderId: string;
  amount: number; // in paise
  currency: string;
  internalOrderId?: string;
}

export interface RazorpayCheckoutSuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        razorpayScriptPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }

  return razorpayScriptPromise;
}

export const paymentService = {
  async createRazorpayOrder(orderId: string): Promise<RazorpayOrderPayload> {
    const res = await apiRequest<{ razorpay: RazorpayOrderPayload }>(
      '/api/payments/create-order',
      {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({ orderId }),
      }
    );
    return res.razorpay;
  },

  async verifyRazorpayPayment(params: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<{ verified: boolean; alreadyProcessed?: boolean; orderId: string }> {
    return apiRequest('/api/payments/verify', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify(params),
    });
  },

  async openRazorpayCheckout(options: {
    keyId: string;
    razorpayOrderId: string;
    amount: number; // in paise
    currency?: string;
    brandName: string;
    description: string;
    prefill?: {
      name?: string;
      email?: string;
      contact?: string;
    };
    notes?: Record<string, string>;
    onSuccess: (response: RazorpayCheckoutSuccess) => void | Promise<void>;
    onDismiss?: () => void;
    onFailure?: (message: string) => void;
  }): Promise<void> {
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      throw new Error(
        'Could not load Razorpay Checkout. Please check your internet connection and try again.'
      );
    }

    const rzp = new window.Razorpay({
      key: options.keyId,
      amount: options.amount,
      currency: options.currency || 'INR',
      name: options.brandName,
      description: options.description,
      order_id: options.razorpayOrderId,
      prefill: {
        name: options.prefill?.name || '',
        email: options.prefill?.email || '',
        contact: options.prefill?.contact || '',
      },
      notes: options.notes || {},
      theme: {
        color: '#EA580C',
      },
      modal: {
        ondismiss: () => {
          options.onDismiss?.();
        },
      },
      handler: (response: RazorpayCheckoutSuccess) => {
        options.onSuccess(response);
      },
    });

    rzp.on('payment.failed', (resp: any) => {
      const msg =
        resp?.error?.description ||
        resp?.error?.reason ||
        'Payment failed or was declined by your bank.';
      options.onFailure?.(msg);
    });

    rzp.open();
  },
};
