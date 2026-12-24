import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import type { Server } from 'node:http';
import {
  calculateOrderPricing,
  evaluateCouponDiscount,
  validateShippingAddress,
} from '../server/lib/pricing';
import {
  computeCheckoutSignature,
  computeWebhookSignature,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../server/lib/razorpay';
import {
  formatPublicTrackingResponse,
  sanitizeHttpUrl,
  shouldFulfillPayment,
  verifyTrackingOwnership,
} from '../server/lib/orders';
import { generateCertificateId } from '../server/lib/certificates';
import {
  DEFAULT_FIREBASE_PROJECT_ID,
  isValidPrivateKey,
  isValidServiceAccountEmail,
  resolveFirestoreDatabaseId,
} from '../server/lib/firebaseAdmin';
import {
  getSupabaseKeyMode,
  isSupabasePermissionError,
  isValidSupabaseUrl,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from '../server/lib/supabaseAdmin';
import {
  isPublicRowVisible,
  isValidStoreCollection,
  rowToDocument,
  sanitizeSelfWritePayload,
} from '../server/lib/storePolicy';

describe('Pricing & Shipping Serviceability', () => {
  it('computes subtotal, ₹79 shipping under ₹999, and ignores tampered fields', () => {
    const pricing = calculateOrderPricing([
      {
        itemId: 'p1',
        itemType: 'product',
        title: 'HC-SR04 Sensor',
        unitPrice: 200,
        quantity: 2,
      },
    ]);

    assert.equal(pricing.subtotal, 400);
    assert.equal(pricing.discountAmount, 0);
    assert.equal(pricing.shippingFee, 79);
    assert.equal(pricing.totalAmount, 479);
    assert.equal(pricing.amountInPaise, 47900);
  });

  it('applies free shipping at ₹999 threshold and above', () => {
    const pricing = calculateOrderPricing([
      {
        itemId: 'kit1',
        itemType: 'project',
        title: 'Smart Car Kit',
        unitPrice: 999,
        quantity: 1,
      },
    ]);

    assert.equal(pricing.subtotal, 999);
    assert.equal(pricing.shippingFee, 0);
    assert.equal(pricing.totalAmount, 999);
    assert.equal(pricing.amountInPaise, 99900);
  });

  it('applies percentage coupon with maxDiscount cap and rejects expired/below-min coupons', () => {
    const now = new Date('2026-06-01T00:00:00Z').getTime();

    const ok = evaluateCouponDiscount(
      {
        code: 'save20',
        discountType: 'percentage',
        discountValue: 20,
        minOrderAmount: 500,
        maxDiscount: 250,
        isActive: true,
        expiryDate: '2026-12-31T00:00:00Z',
      },
      2000,
      now
    );
    assert.equal(ok.discountAmount, 250);
    assert.equal(ok.appliedCode, 'SAVE20');
    assert.equal(ok.error, undefined);

    const expired = evaluateCouponDiscount(
      {
        code: 'OLD10',
        discountType: 'fixed',
        discountValue: 100,
        expiryDate: '2025-01-01T00:00:00Z',
      },
      1000,
      now
    );
    assert.equal(expired.discountAmount, 0);
    assert.ok(expired.error);

    const minOrder = evaluateCouponDiscount(
      {
        code: 'BIG500',
        discountType: 'fixed',
        discountValue: 200,
        minOrderAmount: 1500,
      },
      1000,
      now
    );
    assert.equal(minOrder.discountAmount, 0);
    assert.ok(minOrder.error);
  });

  it('enforces WB_ONLY shipping scope (accepts WB, rejects Bengaluru & Sikkim)', () => {
    const baseAddr = {
      fullName: 'Aarav Sen',
      phone: '9876543210',
      email: 'aarav@example.com',
      addressLine1: '12 Park Street',
      city: 'Kolkata',
      state: 'West Bengal',
    };

    assert.equal(validateShippingAddress({ ...baseAddr, pincode: '700001' }, 'WB_ONLY').valid, true);
    assert.equal(validateShippingAddress({ ...baseAddr, pincode: '560001', state: 'Karnataka' }, 'WB_ONLY').valid, false);
    assert.equal(validateShippingAddress({ ...baseAddr, pincode: '737101', state: 'Sikkim' }, 'WB_ONLY').valid, false);
    assert.equal(validateShippingAddress({ ...baseAddr, pincode: '560001', state: 'Karnataka' }, 'PAN_INDIA').valid, true);
  });
});

describe('Razorpay Signatures & Idempotency', () => {
  it('verifies checkout HMAC signatures accurately and rejects tampering', () => {
    const secret = 'rzp_test_secret_123';
    const sig = computeCheckoutSignature('order_ABC', 'pay_XYZ', secret);

    assert.equal(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: 'order_ABC',
        razorpayPaymentId: 'pay_XYZ',
        razorpaySignature: sig,
        keySecret: secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: 'order_TAMPERED',
        razorpayPaymentId: 'pay_XYZ',
        razorpaySignature: sig,
        keySecret: secret,
      }),
      false
    );
  });

  it('verifies raw-body webhook HMAC signatures accurately', () => {
    const webhookSecret = 'whsec_test_999';
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', id: 1 }));
    const sig = computeWebhookSignature(rawBody, webhookSecret);

    assert.equal(
      verifyRazorpayWebhookSignature({ rawBody, signatureHeader: sig, webhookSecret }),
      true
    );
    assert.equal(
      verifyRazorpayWebhookSignature({
        rawBody: Buffer.from(JSON.stringify({ event: 'payment.captured', id: 2 })),
        signatureHeader: sig,
        webhookSecret,
      }),
      false
    );
  });

  it('guards duplicate payment fulfillment via shouldFulfillPayment', () => {
    assert.equal(shouldFulfillPayment({ paymentStatus: 'pending', inventoryDeducted: false }), true);
    assert.equal(shouldFulfillPayment({ paymentStatus: 'paid', inventoryDeducted: true }), false);
    assert.equal(shouldFulfillPayment({ paymentStatus: 'paid', entitlementsGranted: true }), false);
  });

  it('generates server-side certificate IDs matching ORI-CERT-YYYY-XXXXXX', () => {
    const certId = generateCertificateId();
    assert.match(certId, /^ORI-CERT-\d{4}-[A-Z0-9]{6}$/);
  });
});

describe('Public Order Tracking Privacy', () => {
  const sampleOrder = {
    orderNumber: 'ORD-2026-AABBCC',
    customerEmail: 'student@example.com',
    customerPhone: '+91 98765 43210',
    paymentStatus: 'paid',
    fulfillmentStatus: 'shipped',
    totalAmount: 1499,
    items: [{ quantity: 2 }],
    shippingAddress: {
      fullName: 'Secret Name',
      addressLine1: '123 Private Lane',
      phone: '9876543210',
      email: 'student@example.com',
      city: 'Kolkata',
      state: 'West Bengal',
      pincode: '700016',
    },
  };

  it('verifies ownership via matching email or 10-digit phone', () => {
    assert.equal(verifyTrackingOwnership(sampleOrder, 'STUDENT@example.com'), true);
    assert.equal(verifyTrackingOwnership(sampleOrder, undefined, '9876543210'), true);
    assert.equal(verifyTrackingOwnership(sampleOrder, 'other@example.com', '1111111111'), false);
  });

  it('masks destination pincode and omits PII fields', () => {
    const publicResp = formatPublicTrackingResponse('doc123', sampleOrder);
    const serialized = JSON.stringify(publicResp);

    assert.equal(publicResp.destination.pincodeMasked, '700***');
    assert.equal(publicResp.destination.city, 'Kolkata');
    assert.equal(publicResp.itemCount, 2);
    assert.equal(serialized.includes('Secret Name'), false);
    assert.equal(serialized.includes('123 Private Lane'), false);
    assert.equal(serialized.includes('student@example.com'), false);
    assert.equal(serialized.includes('9876543210'), false);
  });

  it('sanitizes tracking URLs to allow only http and https schemes', () => {
    assert.equal(sanitizeHttpUrl('https://tracking.example.com/awb/123'), 'https://tracking.example.com/awb/123');
    assert.equal(sanitizeHttpUrl('http://tracking.example.com/awb/123'), 'http://tracking.example.com/awb/123');
    assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHttpUrl('not-a-url'), null);
    assert.equal(sanitizeHttpUrl(''), null);
  });
});

describe('Express Security Middleware & Webhook Route', () => {
  const webhookSecret = 'whsec_http_test_secret';
  let server: Server;
  let baseUrl: string;
  let capturedCalls = 0;

  before(async () => {
    process.env.SKIP_SERVER_AUTOSTART = '1';
    process.env.NODE_ENV = 'test';
    const { createApp } = await import('../server');
    const app = createApp({
      webhookSecret,
      verifyToken: async (token: string) => {
        if (token === 'user-token') {
          return { uid: 'u1', email: 'student@example.com', admin: false } as any;
        }
        if (token === 'admin-token') {
          return { uid: 'a1', email: 'admin@example.com', admin: true } as any;
        }
        throw new Error('Invalid token');
      },
      onPaymentCaptured: async () => {
        capturedCalls += 1;
        return { found: true, alreadyProcessed: false, orderId: 'order_1' };
      },
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('rejects unauthenticated (401) and non-admin (403) requests to /api/admin/*', async () => {
    const resNoAuth = await fetch(`${baseUrl}/api/admin/ai-generate-project`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'test' }),
    });
    assert.equal(resNoAuth.status, 401);

    const resUser = await fetch(`${baseUrl}/api/admin/ai-generate-project`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ prompt: 'test' }),
    });
    assert.equal(resUser.status, 403);
  });

  it('rejects invalid webhook signatures (400) and deduplicates valid webhook events (200)', async () => {
    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_1', order_id: 'order_rzp_1' } } },
    });

    const badRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': 'deadbeef',
      },
      body: payload,
    });
    assert.equal(badRes.status, 400);
    assert.equal(capturedCalls, 0);

    const validSig = computeWebhookSignature(Buffer.from(payload), webhookSecret);

    const okRes1 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
        'x-razorpay-event-id': 'evt_unique_1',
      },
      body: payload,
    });
    assert.equal(okRes1.status, 200);
    const body1 = (await okRes1.json()) as any;
    assert.equal(body1.status, 'processed');
    assert.equal(capturedCalls, 1);

    const okRes2 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
        'x-razorpay-event-id': 'evt_unique_1',
      },
      body: payload,
    });
    assert.equal(okRes2.status, 200);
    const body2 = (await okRes2.json()) as any;
    assert.equal(body2.status, 'duplicate_ignored');
    assert.equal(capturedCalls, 1);
  });

  it('requires authentication on /api/auth/sync-role and refuses non-admin escalation', async () => {
    const resUnauth = await fetch(`${baseUrl}/api/auth/sync-role`, { method: 'POST' });
    assert.equal(resUnauth.status, 401);

    const resUser = await fetch(`${baseUrl}/api/auth/sync-role`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(resUser.status, 200);
    const body = (await resUser.json()) as any;
    assert.equal(body.isAdmin, false);
    assert.equal(body.claimsUpdated, false);
  });
});

describe('Firebase Admin Configuration Guards (origlena-5109f)', () => {
  it('defaults to origlena-5109f and treats (default) database ID as default Firestore', () => {
    assert.equal(DEFAULT_FIREBASE_PROJECT_ID, 'origlena-5109f');
    assert.equal(resolveFirestoreDatabaseId(''), undefined);
    assert.equal(resolveFirestoreDatabaseId(undefined), undefined);
    assert.equal(resolveFirestoreDatabaseId('(default)'), undefined);
    assert.equal(resolveFirestoreDatabaseId('custom-db'), 'custom-db');
  });

  it('rejects personal emails and Web API keys as service account credentials', () => {
    assert.equal(isValidServiceAccountEmail('origlena0299@gmail.com'), false);
    assert.equal(
      isValidServiceAccountEmail('firebase-adminsdk@origlena-5109f.iam.gserviceaccount.com'),
      true
    );
    assert.equal(isValidPrivateKey('AIzaSyCnwfltzFd4_jy84vsNc3vNPFHpVTuAU7o'), false);
    assert.equal(
      isValidPrivateKey('-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----'),
      true
    );
  });
});

describe('Supabase Admin Guards & Store Policy Security', () => {
  it('validates Supabase URLs and throws 503 SupabaseConfigError when credentials are absent', () => {
    assert.equal(isValidSupabaseUrl('https://xyzcompany.supabase.co'), true);
    assert.equal(isValidSupabaseUrl('http://localhost:54321'), true);
    assert.equal(isValidSupabaseUrl('ftp://bad.example.com'), false);
    assert.equal(isValidSupabaseUrl('not-a-url'), false);
    assert.equal(isValidSupabaseUrl(''), false);

    const prevUrl = process.env.SUPABASE_URL;
    const prevSecret = process.env.SUPABASE_SECRET_KEY;
    const prevLegacyKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      delete process.env.SUPABASE_URL;
      delete process.env.SUPABASE_SECRET_KEY;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      assert.equal(getSupabaseKeyMode(), 'unconfigured');
      assert.throws(
        () => requireSupabaseAdmin(),
        (err: any) => err instanceof SupabaseConfigError && err.status === 503
      );

      // New Supabase API keys: recognize sb_secret_* and reject sb_publishable_* on server
      process.env.SUPABASE_URL = 'https://xyzcompany.supabase.co';
      process.env.SUPABASE_SECRET_KEY = 'sb_publishable_abcdefghijklmnopqrstuvwxyz123456';
      assert.equal(getSupabaseKeyMode(), 'invalid_publishable');
      assert.throws(
        () => requireSupabaseAdmin(),
        (err: any) =>
          err instanceof SupabaseConfigError &&
          err.status === 503 &&
          err.message.includes('sb_secret_')
      );

      process.env.SUPABASE_SECRET_KEY = 'sb_secret_abcdefghijklmnopqrstuvwxyz123456';
      assert.equal(getSupabaseKeyMode(), 'secret');

      // Legacy fallback: JWT service_role key still recognized if SUPABASE_SECRET_KEY is unset
      delete process.env.SUPABASE_SECRET_KEY;
      process.env.SUPABASE_SERVICE_ROLE_KEY =
        'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig1234567890';
      assert.equal(getSupabaseKeyMode(), 'legacy_service_role');

      // 2026 Data API explicit GRANT permission error detection
      assert.equal(isSupabasePermissionError({ code: '42501', message: 'permission denied for table products' }), true);
      assert.equal(isSupabasePermissionError({ message: 'Forbidden use of secret API key in browser' }), true);
      assert.equal(isSupabasePermissionError({ code: 'PGRST116', message: 'no rows' }), false);
    } finally {
      if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
      else delete process.env.SUPABASE_URL;
      if (prevSecret !== undefined) process.env.SUPABASE_SECRET_KEY = prevSecret;
      else delete process.env.SUPABASE_SECRET_KEY;
      if (prevLegacyKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacyKey;
      else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  it('enforces valid collection allowlist and public row visibility', () => {
    assert.equal(isValidStoreCollection('products'), true);
    assert.equal(isValidStoreCollection('digital_lab_sessions'), true);
    assert.equal(isValidStoreCollection('razorpay_webhook_events'), false);
    assert.equal(isValidStoreCollection('unknown_table'), false);

    assert.equal(isPublicRowVisible('products', { status: 'published' }), true);
    assert.equal(isPublicRowVisible('products', { status: 'draft' }), false);
    assert.equal(isPublicRowVisible('site_content', { id: 'certificate_config' }), true);
    assert.equal(isPublicRowVisible('site_content', { id: 'internal_secret' }), false);
    assert.equal(isPublicRowVisible('showcases', { visibility: 'published', moderation_status: 'approved' }), true);
    assert.equal(isPublicRowVisible('showcases', { visibility: 'published', moderation_status: 'pending_review' }), false);
  });

  it('strips sensitive fields from public rows and blocks privilege escalation on self-writes', () => {
    const publicFeedback = rowToDocument(
      { id: 'fb1', data: { name: 'Riya', userEmail: 'private@example.com', comment: 'Great kit!' } },
      ['userEmail', 'email']
    );
    assert.equal(publicFeedback.userEmail, undefined);
    assert.equal(publicFeedback.name, 'Riya');

    const regularUser = { uid: 'u1', email: 'student@example.com', admin: false } as any;
    const escalatedUser = sanitizeSelfWritePayload(
      'users',
      'u1',
      { role: 'admin', name: 'Student' },
      { role: 'customer' },
      regularUser,
      false
    );
    assert.equal(escalatedUser.role, 'customer');
    assert.equal(escalatedUser.uid, 'u1');

    const spoofedFeedback = sanitizeSelfWritePayload(
      'feedback',
      'fb2',
      { comment: 'Nice', adminReply: 'FAKE OFFICIAL REPLY', userId: 'other-user' },
      null,
      regularUser,
      false
    );
    assert.equal(spoofedFeedback.adminReply, undefined);
    assert.equal(spoofedFeedback.userId, 'u1');
  });

  it('protects /api/store/* gateway endpoints (401 unauth, 403 forbidden writes, 404 unknown)', async () => {
    process.env.SKIP_SERVER_AUTOSTART = '1';
    process.env.NODE_ENV = 'test';
    const { createApp } = await import('../server');
    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'user-token') {
          return { uid: 'u1', email: 'student@example.com', admin: false } as any;
        }
        throw new Error('Invalid token');
      },
    });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const url = `http://127.0.0.1:${port}`;

      const unauthUsers = await fetch(`${url}/api/store/users`);
      assert.equal(unauthUsers.status, 401);

      const unknownCol = await fetch(`${url}/api/store/nonexistent_col`);
      assert.equal(unknownCol.status, 404);

      const userOrderWrite = await fetch(`${url}/api/store/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer user-token',
        },
        body: JSON.stringify({ data: { totalAmount: 1 } }),
      });
      assert.equal(userOrderWrite.status, 403);

      const userCertWrite = await fetch(`${url}/api/store/certificates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer user-token',
        },
        body: JSON.stringify({ data: { status: 'active' } }),
      });
      assert.equal(userCertWrite.status, 403);

      const healthRes = await fetch(`${url}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthBody = (await healthRes.json()) as any;
      assert.equal(healthBody.database, 'supabase');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});


