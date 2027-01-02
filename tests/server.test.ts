import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { describe, it, before, after } from 'node:test';
import type { Server } from 'node:http';
import {
  calculateOrderPricing,
  evaluateCouponDiscount,
  validateShippingAddress,
} from '../server/lib/pricing';
import {
  rowToCouponRule,
  validateCouponForSubtotal,
} from '../server/lib/coupons';
import {
  formatPublicTrackingResponse,
  sanitizeHttpUrl,
  shouldFulfillPayment,
  verifyTrackingOwnership,
} from '../server/lib/orders';
import { generateCertificateId } from '../server/lib/certificates';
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
  STORE_POLICIES,
} from '../server/lib/storePolicy';
import {
  buildProjectRowFromProductKit,
  isUuidString,
  resolveEffectiveProductType,
  resolveEntitySlug,
  syncProductKitToProject,
} from '../server/lib/catalogSync';
import {
  buildSignedMockWebhook,
  signPayload,
  verifyHmacSignature,
  WEBHOOK_REPLAY_TOLERANCE_SECONDS,
} from '../server/payments';
import {
  buildLockedUpiIntent,
  formatPaiseInr,
  getMerchantUpiVpa,
  getUpiHealthInfo,
  isValidUpiVpa,
  isValidUtr,
  parseAmountToPaise,
  signUpiBridgeWebhook,
} from '../server/payments/upiBridge';
import {
  getOrderDigitalLabSlugs,
  getOrderItemDigitalLabSlug,
  orderHasDigitalLab,
} from '../server/lib/orderLab';
import {
  extractCatalogObjectPath,
  sanitizeUploadFolder,
  validateImageUploadInput,
} from '../server/lib/storage';

describe('Pricing & Shipping Serviceability', () => {
  it('computes subtotal, ₹49 shipping under ₹999, and ignores tampered fields', () => {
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
    assert.equal(pricing.shippingFee, 49);
    assert.equal(pricing.totalAmount, 449);
    assert.equal(pricing.amountInPaise, 44900);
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

describe('Payment Fulfillment Guard & Certificate ID', () => {
  it('guards duplicate payment fulfillment via shouldFulfillPayment', () => {
    assert.equal(shouldFulfillPayment({ paymentStatus: 'pending', inventoryDeducted: false }), true);
    assert.equal(shouldFulfillPayment({ paymentStatus: 'paid', inventoryDeducted: true }), false);
    assert.equal(shouldFulfillPayment({ paymentStatus: 'paid', entitlementsGranted: true }), false);
  });

  it('generates server-side certificate IDs matching CL-CERT-YYYY-XXXXXX by default and honors custom prefixes', () => {
    const certId = generateCertificateId();
    assert.match(certId, /^CL-CERT-\d{4}-[A-Z0-9]{6}$/);
    const legacyId = generateCertificateId('ORI-CERT');
    assert.match(legacyId, /^ORI-CERT-\d{4}-[A-Z0-9]{6}$/);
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

describe('Express Security Middleware', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    process.env.SKIP_SERVER_AUTOSTART = '1';
    process.env.NODE_ENV = 'test';
    const { createApp } = await import('../server');
    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'user-token') {
          return { uid: 'u1', email: 'student@example.com', admin: false } as any;
        }
        if (token === 'admin-token') {
          return { uid: 'a1', email: 'admin@example.com', admin: true } as any;
        }
        throw new Error('Invalid token');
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
    const resNoAuth = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'test' }),
    });
    assert.equal(resNoAuth.status, 401);

    const resUser = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer user-token',
      },
      body: JSON.stringify({ message: 'test' }),
    });
    assert.equal(resUser.status, 403);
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
    assert.equal(isValidStoreCollection('showcases'), false);
    assert.equal(isValidStoreCollection('classrooms'), false);
    assert.equal(isValidStoreCollection('maker_profiles'), false);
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

describe('Pluggable Payment Gateway Layer (HMAC, Replay, Idempotency & Provider Gate)', () => {
  it('accepts valid HMAC-SHA256 signatures and rejects tampered body or >5m old timestamp', () => {
    const secret = 'test-webhook-secret-xyz';
    const rawBody = Buffer.from(JSON.stringify({ event_id: 'evt_1', order_id: 'ORD-1' }), 'utf8');
    const nowSec = Math.floor(Date.now() / 1000);
    const ts = String(nowSec);
    const sig = signPayload(rawBody, ts, secret);

    const validRes = verifyHmacSignature({
      rawBody,
      timestamp: ts,
      signature: sig,
      secret,
      nowMs: nowSec * 1000,
    });
    assert.equal(validRes.valid, true);

    const tamperedBody = Buffer.from(JSON.stringify({ event_id: 'evt_1', order_id: 'ORD-HACKED' }), 'utf8');
    const tamperedRes = verifyHmacSignature({
      rawBody: tamperedBody,
      timestamp: ts,
      signature: sig,
      secret,
      nowMs: nowSec * 1000,
    });
    assert.equal(tamperedRes.valid, false);

    const staleTs = String(nowSec - (WEBHOOK_REPLAY_TOLERANCE_SECONDS + 30));
    const staleSig = signPayload(rawBody, staleTs, secret);
    const staleRes = verifyHmacSignature({
      rawBody,
      timestamp: staleTs,
      signature: staleSig,
      secret,
      nowMs: nowSec * 1000,
    });
    assert.equal(staleRes.valid, false);
  });

  it('rejects tampered/stale webhooks with 401 and deduplicates repeated event_id with 200 duplicate:true', async () => {
    const { createApp } = await import('../server');
    const prevProvider = process.env.PAYMENT_PROVIDER;
    const prevSecret = process.env.WEBHOOK_SECRET;
    process.env.PAYMENT_PROVIDER = 'mock';
    process.env.WEBHOOK_SECRET = 'unit-test-hmac-secret';

    let finalizeCalls = 0;
    const app = createApp({
      verifyToken: async () => ({ uid: 'user-1', email: 'buyer@example.com' }),
      onUnifiedFinalizePaidOrder: async (params) => {
        finalizeCalls += 1;
        return { found: true, already_processed: false, order_id: params.orderId };
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Valid signed webhook succeeds and calls finalizer once
      const good = buildSignedMockWebhook({
        orderId: 'ORD-2026-ABCDEF',
        sessionId: '11111111-1111-4111-8111-111111111111',
        outcome: 'succeeded',
        eventId: 'evt_dedupe_001',
        secret: 'unit-test-hmac-secret',
      });
      const res1 = await fetch(`${baseUrl}/api/webhooks/payment`, {
        method: 'POST',
        headers: good.headers,
        body: good.rawBody,
      });
      assert.equal(res1.status, 200);
      const body1 = (await res1.json()) as any;
      assert.equal(body1.ok, true);
      assert.equal(finalizeCalls, 1);

      // 2. Duplicate event_id returns 200 { ok: true, duplicate: true } without re-running finalizer
      const resDup = await fetch(`${baseUrl}/api/webhooks/payment`, {
        method: 'POST',
        headers: good.headers,
        body: good.rawBody,
      });
      assert.equal(resDup.status, 200);
      const bodyDup = (await resDup.json()) as any;
      assert.equal(bodyDup.ok, true);
      assert.equal(bodyDup.duplicate, true);
      assert.equal(finalizeCalls, 1);

      // 3. Tampered body returns 401
      const tampered = Buffer.from(
        good.rawBody.toString('utf8').replace('ORD-2026-ABCDEF', 'ORD-2026-TAMPER'),
        'utf8'
      );
      const resTamper = await fetch(`${baseUrl}/api/webhooks/payment`, {
        method: 'POST',
        headers: good.headers,
        body: tampered,
      });
      assert.equal(resTamper.status, 401);

      // 4. Stale timestamp (>5 min old) returns 401
      const stale = buildSignedMockWebhook({
        orderId: 'ORD-2026-ABCDEF',
        sessionId: '11111111-1111-4111-8111-111111111111',
        outcome: 'succeeded',
        eventId: 'evt_stale_001',
        timestampSeconds: Math.floor(Date.now() / 1000) - 600,
        secret: 'unit-test-hmac-secret',
      });
      const resStale = await fetch(`${baseUrl}/api/webhooks/payment`, {
        method: 'POST',
        headers: stale.headers,
        body: stale.rawBody,
      });
      assert.equal(resStale.status, 401);
      assert.equal(finalizeCalls, 1);
    } finally {
      if (prevProvider === undefined) delete process.env.PAYMENT_PROVIDER;
      else process.env.PAYMENT_PROVIDER = prevProvider;
      if (prevSecret === undefined) delete process.env.WEBHOOK_SECRET;
      else process.env.WEBHOOK_SECRET = prevSecret;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('returns 403 on POST /api/payments/mock-webhook when PAYMENT_PROVIDER !== mock', async () => {
    const { createApp } = await import('../server');
    const prevProvider = process.env.PAYMENT_PROVIDER;
    process.env.PAYMENT_PROVIDER = 'razorpay';

    const app = createApp({
      verifyToken: async () => ({ uid: 'user-1', email: 'buyer@example.com' }),
    });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/payments/mock-webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-user-token',
        },
        body: JSON.stringify({
          sessionId: '11111111-1111-4111-8111-111111111111',
          outcome: 'succeeded',
        }),
      });
      assert.equal(res.status, 403);
    } finally {
      if (prevProvider === undefined) delete process.env.PAYMENT_PROVIDER;
      else process.env.PAYMENT_PROVIDER = prevProvider;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('requires authentication on initiate and status endpoints', async () => {
    const { createApp } = await import('../server');
    const app = createApp({
      verifyToken: async () => {
        throw new Error('Unauthorized');
      },
    });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const initRes = await fetch(`http://127.0.0.1:${port}/api/payments/initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: 'ORD-2026-ABCDEF' }),
      });
      assert.equal(initRes.status, 401);

      const statusRes = await fetch(
        `http://127.0.0.1:${port}/api/payments/status/11111111-1111-4111-8111-111111111111`
      );
      assert.equal(statusRes.status, 401);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Unique-Paise UPI Bridge Gateway (Integer Paise, UTR, HMAC & Auth Guards)', () => {
  it('converts INR and paise inputs to exact integer paise with zero floating-point drift', () => {
    assert.equal(parseAmountToPaise({ amount_paise: 97814 }), 97814);
    assert.equal(parseAmountToPaise({ amount_paise: '97814' }), 97814);
    assert.equal(parseAmountToPaise({ amount_inr: '978.14' }), 97814);
    assert.equal(parseAmountToPaise({ amount_inr: 19.99 }), 1999);
    assert.equal(parseAmountToPaise({ amount_inr: '₹1,299.05' }), 129905);
    assert.equal(parseAmountToPaise({ amount_inr: '500' }), 50000);

    // Rejects invalid, negative, zero, or >2 decimal inputs
    assert.equal(parseAmountToPaise({ amount_paise: 0 }), null);
    assert.equal(parseAmountToPaise({ amount_paise: -50 }), null);
    assert.equal(parseAmountToPaise({ amount_paise: 99.5 }), null);
    assert.equal(parseAmountToPaise({ amount_inr: '12.345' }), null);
    assert.equal(parseAmountToPaise({ amount_inr: '-10.00' }), null);
    assert.equal(parseAmountToPaise({ amount_inr: 'abc' }), null);

    assert.equal(formatPaiseInr(97814), '978.14');
    assert.equal(formatPaiseInr(50005), '500.05');
  });

  it('validates 12-digit numeric UTRs, UPI VPAs, and builds exact upi://pay intent URLs', () => {
    assert.equal(isValidUtr('435812345678'), true);
    assert.equal(isValidUtr(' 435812345678 '), true);
    assert.equal(isValidUtr('12345678901'), false);
    assert.equal(isValidUtr('1234567890123'), false);
    assert.equal(isValidUtr('43581234567A'), false);
    assert.equal(isValidUtr(''), false);

    assert.equal(isValidUpiVpa('craftolearn@okicici'), true);
    assert.equal(isValidUpiVpa('craftolearn@ybl2'), true);
    assert.equal(isValidUpiVpa('not-a-vpa'), false);
    assert.equal(getMerchantUpiVpa('  "craftolearn@okicici"  '), 'craftolearn@okicici');
    assert.equal(getMerchantUpiVpa("'shop@ybl'"), 'shop@ybl');
    assert.deepEqual(getUpiHealthInfo(''), { upiConfigured: false, upiConfigIssue: 'missing' });
    assert.deepEqual(getUpiHealthInfo('bad-vpa'), { upiConfigured: false, upiConfigIssue: 'invalid_format' });
    assert.deepEqual(getUpiHealthInfo('"craftolearn@okicici"'), { upiConfigured: true, upiConfigIssue: null });

    const intent = buildLockedUpiIntent({
      vpa: 'craftolearn@okicici',
      merchantName: 'CraftoLearn',
      orderId: 'ORD-2026-XYZ',
      lockedAmountPaise: 97814,
    });
    assert.ok(intent.startsWith('upi://pay?'));
    assert.ok(intent.includes('pa=craftolearn%40okicici'));
    assert.ok(intent.includes('am=978.14'));
    assert.ok(intent.includes('cu=INR'));
  });

  it('verifies raw-body HMAC-SHA256 on POST /api/webhooks/upi-bridge and rejects tampered/stale requests with 401', async () => {
    const { createApp } = await import('../server');
    const secret = 'upi-bridge-test-secret-2026';
    const captured: Array<{ amountPaise: number; utrNumber: string | null }> = [];

    const app = createApp({
      upiBridgeSecret: secret,
      onVerifyUpiWebhook: async (payload) => {
        captured.push({ amountPaise: payload.amountPaise, utrNumber: payload.utrNumber });
        return { matched: true, order_id: 'ORD-UPI-001' };
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Valid signed bridge webhook passes with 200 and exact integer paise
      const payload = JSON.stringify({
        amount_inr: '978.14',
        utr_number: '435812345678',
        sender_name: 'Student Buyer',
        source_app: 'gpay',
      });
      const good = signUpiBridgeWebhook({ rawBody: payload, secret });
      const resOk = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: good.headers,
        body: good.rawBody,
      });
      assert.equal(resOk.status, 200);
      assert.equal(captured.length, 1);
      assert.equal(captured[0].amountPaise, 97814);
      assert.equal(captured[0].utrNumber, '435812345678');

      // 2. Tampered body returns 401
      const tampered = Buffer.from(payload.replace('978.14', '1.00'), 'utf8');
      const resTamper = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: good.headers,
        body: tampered,
      });
      assert.equal(resTamper.status, 401);
      assert.equal(captured.length, 1);

      // 3. Stale timestamp (>5 min old) returns 401
      const stale = signUpiBridgeWebhook({
        rawBody: payload,
        secret,
        timestampSeconds: Math.floor(Date.now() / 1000) - 600,
      });
      const resStale = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: stale.headers,
        body: stale.rawBody,
      });
      assert.equal(resStale.status, 401);
      assert.equal(captured.length, 1);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('accepts valid HMAC-signed webhook with utr: null or omitted (e.g., FamPay) and rejects invalid non-empty UTR with 400', async () => {
    const { createApp } = await import('../server');
    const secret = 'upi-bridge-fampay-secret-2026';
    const captured: Array<{
      amountPaise: number;
      utrNumber: string | null;
      senderName: string | null;
      sourceApp: string | null;
      rawPayload: Record<string, unknown>;
    }> = [];

    const app = createApp({
      upiBridgeSecret: secret,
      onVerifyUpiWebhook: async (payload) => {
        captured.push({
          amountPaise: payload.amountPaise,
          utrNumber: payload.utrNumber,
          senderName: payload.senderName,
          sourceApp: payload.sourceApp,
          rawPayload: payload.rawPayload,
        });
        return { matched: true, order_id: 'ORD-FAMPAY-001' };
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. FamPay-style banner with explicit utr: null
      const nullUtrPayload = JSON.stringify({
        amount_paise: 97814,
        utr: null,
        sender_name: 'Riya Das',
        source_app: 'fampay',
      });
      const signedNull = signUpiBridgeWebhook({ rawBody: nullUtrPayload, secret });
      const resNull = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: signedNull.headers,
        body: signedNull.rawBody,
      });
      assert.equal(resNull.status, 200);
      assert.equal(captured.length, 1);
      assert.equal(captured[0].amountPaise, 97814);
      assert.equal(captured[0].utrNumber, null);
      assert.equal(captured[0].senderName, 'Riya Das');
      assert.equal(captured[0].sourceApp, 'fampay');
      assert.deepEqual(captured[0].rawPayload, JSON.parse(nullUtrPayload));

      // 2. Omitted utr / utr_number
      const omittedPayload = JSON.stringify({
        amount_paise: 50007,
        sender_name: 'Aarav Sen',
        source_app: 'fampay',
      });
      const signedOmitted = signUpiBridgeWebhook({ rawBody: omittedPayload, secret });
      const resOmitted = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: signedOmitted.headers,
        body: signedOmitted.rawBody,
      });
      assert.equal(resOmitted.status, 200);
      assert.equal(captured.length, 2);
      assert.equal(captured[1].utrNumber, null);

      // 3. Invalid non-empty utr returns 400
      const invalidUtr = signUpiBridgeWebhook({
        rawBody: JSON.stringify({ amount_paise: 97814, utr: '12345' }),
        secret,
      });
      const resInvalid = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: invalidUtr.headers,
        body: invalidUtr.rawBody,
      });
      assert.equal(resInvalid.status, 400);
      assert.equal(captured.length, 2);

      // 4. Non-string utr returns 400
      const numericUtr = signUpiBridgeWebhook({
        rawBody: JSON.stringify({ amount_paise: 97814, utr_number: 123456789012 }),
        secret,
      });
      const resNumeric = await fetch(`${baseUrl}/api/webhooks/upi-bridge`, {
        method: 'POST',
        headers: numericUtr.headers,
        body: numericUtr.rawBody,
      });
      assert.equal(resNumeric.status, 400);
      assert.equal(captured.length, 2);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('gates simulator (403 when disabled) and protects admin UTR review routes (401/403)', async () => {
    const { createApp } = await import('../server');
    const prevAllow = process.env.ALLOW_UPI_SIMULATOR;
    process.env.ALLOW_UPI_SIMULATOR = 'false';

    const app = createApp({
      upiBridgeSecret: 'sim-test-secret',
      verifyToken: async (token: string) => {
        if (token === 'user-token') return { uid: 'u1', email: 'student@example.com', admin: false } as any;
        if (token === 'admin-token') return { uid: 'a1', email: 'admin@example.com', admin: true } as any;
        throw new Error('Unauthorized');
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // Simulator returns 403 for admin when ALLOW_UPI_SIMULATOR !== 'true'
      const simDisabled = await fetch(`${baseUrl}/api/payments/upi/simulate-bridge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({ amountPaise: 97814 }),
      });
      assert.equal(simDisabled.status, 403);

      // Admin review queue enforces 401 & 403
      const qNoAuth = await fetch(`${baseUrl}/api/admin/upi/review-queue`);
      assert.equal(qNoAuth.status, 401);

      const qUser = await fetch(`${baseUrl}/api/admin/upi/review-queue`, {
        headers: { Authorization: 'Bearer user-token' },
      });
      assert.equal(qUser.status, 403);

      // Admin resolve enforces 401 & 403
      const rNoAuth = await fetch(`${baseUrl}/api/admin/upi/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: '11111111-1111-4111-8111-111111111111', action: 'approve' }),
      });
      assert.equal(rNoAuth.status, 401);

      const rUser = await fetch(`${baseUrl}/api/admin/upi/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer user-token',
        },
        body: JSON.stringify({ sessionId: '11111111-1111-4111-8111-111111111111', action: 'approve' }),
      });
      assert.equal(rUser.status, 403);
    } finally {
      if (prevAllow === undefined) delete process.env.ALLOW_UPI_SIMULATOR;
      else process.env.ALLOW_UPI_SIMULATOR = prevAllow;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Mobile App API Layer (/api/mobile/*)', () => {
  it('enforces X-App-Key (missing/invalid -> 401), supports comma-separated key rotation, and validates X-App-Version-Code', async () => {
    const { createApp } = await import('../server');
    const prevKey = process.env.MOBILE_APP_API_KEY;
    const prevSite = process.env.SITE_URL;
    process.env.MOBILE_APP_API_KEY = 'primary-mobile-key-2026, rotated-backup-key-2027';
    process.env.SITE_URL = 'https://www.craftolearn.in';

    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'valid-mobile-user') {
          return { uid: 'm-user-1', email: 'android@example.com', admin: false } as any;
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
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Missing X-App-Key -> 401
      const resMissing = await fetch(`${baseUrl}/api/mobile/bootstrap`);
      assert.equal(resMissing.status, 401);
      const bodyMissing = (await resMissing.json()) as any;
      assert.equal(bodyMissing.ok, false);
      assert.equal(bodyMissing.error, 'Invalid or missing app API key');

      // 2. Invalid X-App-Key -> 401
      const resInvalid = await fetch(`${baseUrl}/api/mobile/bootstrap`, {
        headers: { 'X-App-Key': 'wrong-key' },
      });
      assert.equal(resInvalid.status, 401);
      const bodyInvalid = (await resInvalid.json()) as any;
      assert.equal(bodyInvalid.ok, false);
      assert.equal(bodyInvalid.error, 'Invalid or missing app API key');

      // 3. Valid primary key -> 200
      const resPrimary = await fetch(`${baseUrl}/api/mobile/bootstrap`, {
        headers: {
          'X-App-Key': 'primary-mobile-key-2026',
          'X-App-Version-Code': '2',
        },
      });
      assert.equal(resPrimary.status, 200);
      const bodyPrimary = (await resPrimary.json()) as any;
      assert.equal(bodyPrimary.ok, true);
      assert.equal(bodyPrimary.data.activeBaseUrl, 'https://www.craftolearn.in');
      assert.equal(bodyPrimary.data.minVersionCode, 2);
      assert.equal(bodyPrimary.data.latestVersionCode, 8);
      assert.equal(bodyPrimary.data.latestVersionName, '6.0.0');
      assert.equal(bodyPrimary.data.freeShippingThresholdInr, 999);
      assert.equal(typeof bodyPrimary.data.releaseNotes, 'string');
      assert.equal(typeof bodyPrimary.data.apkUrl, 'string');
      assert.equal(bodyPrimary.data.maintenanceMode, false);
      assert.ok(Array.isArray(bodyPrimary.data.categories));

      // 4. Valid rotated secondary key -> 200
      const resRotated = await fetch(`${baseUrl}/api/mobile/bootstrap`, {
        headers: { 'X-App-Key': 'rotated-backup-key-2027' },
      });
      assert.equal(resRotated.status, 200);

      // 5. Invalid X-App-Version-Code -> 400
      const resBadVer = await fetch(`${baseUrl}/api/mobile/bootstrap`, {
        headers: {
          'X-App-Key': 'primary-mobile-key-2026',
          'X-App-Version-Code': 'v2-beta',
        },
      });
      assert.equal(resBadVer.status, 400);

      // 6. Protected /api/mobile/orders without Bearer token -> 401
      const resOrdersNoBearer = await fetch(`${baseUrl}/api/mobile/orders`, {
        headers: { 'X-App-Key': 'primary-mobile-key-2026' },
      });
      assert.equal(resOrdersNoBearer.status, 401);
      const bodyOrdersNoBearer = (await resOrdersNoBearer.json()) as any;
      assert.equal(bodyOrdersNoBearer.ok, false);

      // 7. Protected /api/mobile/orders with invalid Bearer token -> 401
      const resOrdersBadBearer = await fetch(`${baseUrl}/api/mobile/orders`, {
        headers: {
          'X-App-Key': 'primary-mobile-key-2026',
          Authorization: 'Bearer expired-token',
        },
      });
      assert.equal(resOrdersBadBearer.status, 401);

      // 8. Protected /api/mobile/upi/status/:sessionId without Bearer -> 401, invalid UUID -> 400
      const resUpiNoAuth = await fetch(
        `${baseUrl}/api/mobile/upi/status/11111111-1111-4111-8111-111111111111`,
        { headers: { 'X-App-Key': 'primary-mobile-key-2026' } }
      );
      assert.equal(resUpiNoAuth.status, 401);

      const resUpiBadUuid = await fetch(`${baseUrl}/api/mobile/upi/status/not-a-uuid`, {
        headers: {
          'X-App-Key': 'primary-mobile-key-2026',
          Authorization: 'Bearer valid-mobile-user',
        },
      });
      assert.equal(resUpiBadUuid.status, 400);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      if (prevSite === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = prevSite;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Shared Coupon Validator (POST /api/coupons/validate & server/lib/coupons)', () => {
  const sampleRows: Record<string, any> = {
    SAVE20: {
      id: 'coupon-row-secret-id-1',
      code: 'SAVE20',
      is_active: true,
      used_count: 12,
      data: {
        code: 'SAVE20',
        discountType: 'percentage',
        discountValue: 20,
        maxDiscount: 250,
        minOrderAmount: 500,
        usageLimit: 100,
        expiryDate: '2099-12-31T23:59:59Z',
        description: '20% off up to ₹250 on kits above ₹500',
      },
    },
    FLAT150: {
      id: 'coupon-row-secret-id-2',
      code: 'FLAT150',
      is_active: true,
      used_count: 0,
      data: {
        code: 'FLAT150',
        discountType: 'fixed',
        discountValue: 150,
        minSpend: 400,
        description: 'Flat ₹150 off',
      },
    },
    EXPIRED10: {
      id: 'coupon-row-secret-id-3',
      code: 'EXPIRED10',
      is_active: true,
      used_count: 0,
      data: {
        code: 'EXPIRED10',
        discountType: 'percentage',
        discountValue: 10,
        expiryDate: '2020-01-01T00:00:00Z',
      },
    },
    INACTIVE50: {
      id: 'coupon-row-secret-id-4',
      code: 'INACTIVE50',
      is_active: false,
      used_count: 0,
      data: {
        code: 'INACTIVE50',
        discountType: 'fixed',
        discountValue: 50,
      },
    },
    MAXEDOUT: {
      id: 'coupon-row-secret-id-5',
      code: 'MAXEDOUT',
      is_active: true,
      used_count: 10,
      data: {
        code: 'MAXEDOUT',
        discountType: 'fixed',
        discountValue: 100,
        usageLimit: 10,
      },
    },
  };

  const lookupFake = async (code: string) => {
    const row = sampleRows[code];
    return row ? rowToCouponRule(row, code) : null;
  };

  it('computes identical discount via validateCouponForSubtotal and calculateOrderPricing', async () => {
    const subtotal = 2000;
    const preview = await validateCouponForSubtotal({
      code: '  save20  ',
      subtotal,
      lookupCoupon: lookupFake,
    });
    assert.equal(preview.ok, true);
    if (!preview.ok) return;

    const rule = await lookupFake('SAVE20');
    const orderPricing = calculateOrderPricing(
      [
        {
          itemId: 'kit-1',
          itemType: 'product',
          title: 'ESP32 Starter Kit',
          unitPrice: 1000,
          quantity: 2,
        },
      ],
      rule
    );

    assert.equal(preview.data.code, 'SAVE20');
    assert.equal(preview.data.discountAmount, 250);
    assert.equal(preview.data.discountAmount, orderPricing.discountAmount);
    assert.equal(preview.data.code, orderPricing.appliedCouponCode);
  });

  it('allows guest POST /api/coupons/validate without auth and does not leak raw coupons metadata', async () => {
    const { createApp } = await import('../server');
    const app = createApp({ lookupCouponByCode: lookupFake });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Valid guest request (no Authorization header)
      const resOk = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: '  flat150 ', subtotal: 800 }),
      });
      assert.equal(resOk.status, 200);
      const bodyOk = (await resOk.json()) as any;
      assert.equal(bodyOk.ok, true);
      assert.deepEqual(bodyOk.data, {
        code: 'FLAT150',
        discountType: 'fixed',
        discountValue: 150,
        discountAmount: 150,
        minOrderAmount: 400,
        description: 'Flat ₹150 off',
      });
      // Must never leak DB IDs or internal usage counters
      assert.equal(bodyOk.data.id, undefined);
      assert.equal(bodyOk.data.usedCount, undefined);
      assert.equal(bodyOk.data.used_count, undefined);
      assert.equal(bodyOk.data.usageLimit, undefined);

      // 2. Below minimum order -> 400 MIN_ORDER
      const resMin = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'SAVE20', subtotal: 300 }),
      });
      assert.equal(resMin.status, 400);
      const bodyMin = (await resMin.json()) as any;
      assert.equal(bodyMin.ok, false);
      assert.equal(bodyMin.code, 'MIN_ORDER');
      assert.equal(bodyMin.minOrderAmount, 500);

      // 3. Expired -> 400 EXPIRED
      const resExp = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'EXPIRED10', subtotal: 1000 }),
      });
      assert.equal(resExp.status, 400);
      assert.equal(((await resExp.json()) as any).code, 'EXPIRED');

      // 4. Inactive -> 400 INACTIVE
      const resInact = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'INACTIVE50', subtotal: 1000 }),
      });
      assert.equal(resInact.status, 400);
      assert.equal(((await resInact.json()) as any).code, 'INACTIVE');

      // 5. Usage limit reached -> 400 USAGE_LIMIT
      const resMax = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'MAXEDOUT', subtotal: 1000 }),
      });
      assert.equal(resMax.status, 400);
      assert.equal(((await resMax.json()) as any).code, 'USAGE_LIMIT');

      // 6. Unknown code -> 400 NOT_FOUND
      const resUnknown = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'NOPE999', subtotal: 1000 }),
      });
      assert.equal(resUnknown.status, 400);
      assert.equal(((await resUnknown.json()) as any).code, 'NOT_FOUND');

      // 7. Invalid payload / characters -> 400 INVALID_INPUT
      const resBadChars = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'BAD CODE; DROP TABLE', subtotal: 1000 }),
      });
      assert.equal(resBadChars.status, 400);
      assert.equal(((await resBadChars.json()) as any).code, 'INVALID_INPUT');

      const resNegSub = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'FLAT150', subtotal: -50 }),
      });
      assert.equal(resNegSub.status, 400);
      assert.equal(((await resNegSub.json()) as any).code, 'INVALID_INPUT');

      // 8. Raw /api/store/coupons stays blocked for guests (401)
      const resRawStore = await fetch(`${baseUrl}/api/store/coupons`);
      assert.equal(resRawStore.status, 401);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Saved Addresses & Free Geocoding Proxy (/api/addresses, /api/mobile/addresses, /api/geo/*)', () => {
  function createInMemoryAddressStore() {
    const rows = new Map<string, any>();
    let seq = 1;
    const nextUuid = () =>
      `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

    const store = {
      async listByUser(userId: string) {
        return Array.from(rows.values())
          .filter((r) => r.userId === userId)
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
      },
      async countByUser(userId: string) {
        return Array.from(rows.values()).filter((r) => r.userId === userId).length;
      },
      async getById(userId: string, id: string) {
        const found = rows.get(id);
        return found && found.userId === userId ? found : null;
      },
      async create(userId: string, fields: any) {
        const id = nextUuid();
        if (fields.is_default) {
          for (const [k, v] of rows.entries()) {
            if (v.userId === userId) rows.set(k, { ...v, isDefault: false });
          }
        }
        const now = new Date().toISOString();
        const record = {
          id,
          userId,
          label: fields.label,
          customLabel: fields.custom_label,
          fullName: fields.full_name,
          phone: fields.phone,
          altPhone: fields.alt_phone,
          addressLine1: fields.address_line1,
          addressLine2: fields.address_line2,
          landmark: fields.landmark,
          city: fields.city,
          state: fields.state,
          pincode: fields.pincode,
          deliveryInstructions: fields.delivery_instructions,
          latitude: fields.latitude,
          longitude: fields.longitude,
          formattedMapAddress: fields.formatted_map_address,
          isDefault: fields.is_default,
          createdAt: now,
          updatedAt: now,
        };
        rows.set(id, record);
        return record;
      },
      async update(userId: string, id: string, fields: any) {
        const existing = rows.get(id);
        if (!existing || existing.userId !== userId) return null;
        if (fields.is_default) {
          for (const [k, v] of rows.entries()) {
            if (v.userId === userId && k !== id) rows.set(k, { ...v, isDefault: false });
          }
        }
        const updated = {
          ...existing,
          ...(fields.label !== undefined ? { label: fields.label } : {}),
          ...(fields.city !== undefined ? { city: fields.city } : {}),
          ...(fields.pincode !== undefined ? { pincode: fields.pincode } : {}),
          ...(fields.is_default !== undefined ? { isDefault: fields.is_default } : {}),
          updatedAt: new Date().toISOString(),
        };
        rows.set(id, updated);
        return updated;
      },
      async setDefault(userId: string, id: string) {
        const existing = rows.get(id);
        if (!existing || existing.userId !== userId) return null;
        for (const [k, v] of rows.entries()) {
          if (v.userId === userId) rows.set(k, { ...v, isDefault: k === id });
        }
        return rows.get(id);
      },
      async remove(userId: string, id: string) {
        const existing = rows.get(id);
        if (!existing || existing.userId !== userId) return false;
        rows.delete(id);
        return true;
      },
    };
    return store;
  }

  it('enforces auth (401), strict phone/PIN/coord validation (400), ownership, and mobile API parity', async () => {
    const { createApp } = await import('../server');
    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'addr-mobile-key-2026';

    const addressStore = createInMemoryAddressStore();
    const app = createApp({
      addressStore,
      verifyToken: async (token: string) => {
        if (token === 'user-a') return { uid: 'uid-a', email: 'a@example.com', admin: false } as any;
        if (token === 'user-b') return { uid: 'uid-b', email: 'b@example.com', admin: false } as any;
        throw new Error('Unauthorized');
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Web /api/addresses without Bearer -> 401
      const noAuth = await fetch(`${baseUrl}/api/addresses`);
      assert.equal(noAuth.status, 401);

      // 2. Invalid phone -> 400
      const badPhone = await fetch(`${baseUrl}/api/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-a' },
        body: JSON.stringify({
          fullName: 'Aarav Sen',
          phone: '12345',
          addressLine1: 'Flat 3B, Greenview',
          city: 'Kolkata',
          state: 'West Bengal',
          pincode: '700091',
        }),
      });
      assert.equal(badPhone.status, 400);

      // 3. Invalid PIN -> 400
      const badPin = await fetch(`${baseUrl}/api/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-a' },
        body: JSON.stringify({
          fullName: 'Aarav Sen',
          phone: '9876543210',
          addressLine1: 'Flat 3B, Greenview',
          city: 'Kolkata',
          state: 'West Bengal',
          pincode: '7000',
        }),
      });
      assert.equal(badPin.status, 400);

      // 4. Valid create auto-marks first address as default
      const createdRes = await fetch(`${baseUrl}/api/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-a' },
        body: JSON.stringify({
          label: 'Hostel',
          fullName: 'Aarav Sen',
          phone: '+91 98765 43210',
          addressLine1: 'Room 204, Tagore Hostel',
          addressLine2: 'Salt Lake Sector V',
          city: 'Kolkata',
          state: 'West Bengal',
          pincode: '700091',
          latitude: 22.5726,
          longitude: 88.3639,
          formattedMapAddress: 'Salt Lake Sector V, Kolkata, West Bengal 700091',
        }),
      });
      assert.equal(createdRes.status, 201);
      const createdBody = (await createdRes.json()) as any;
      assert.equal(createdBody.address.isDefault, true);
      assert.equal(createdBody.address.phone, '9876543210');
      assert.equal(createdBody.address.label, 'Hostel');
      const addrId = createdBody.address.id;

      // 5. Cross-user update/delete fails with 404
      const crossPatch = await fetch(`${baseUrl}/api/addresses/${addrId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-b' },
        body: JSON.stringify({ city: 'Howrah' }),
      });
      assert.equal(crossPatch.status, 404);

      const crossDel = await fetch(`${baseUrl}/api/addresses/${addrId}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer user-b' },
      });
      assert.equal(crossDel.status, 404);

      // 6. Mobile /api/mobile/addresses enforces X-App-Key and Bearer
      const mobNoKey = await fetch(`${baseUrl}/api/mobile/addresses`, {
        headers: { Authorization: 'Bearer user-a' },
      });
      assert.equal(mobNoKey.status, 401);

      const mobNoBearer = await fetch(`${baseUrl}/api/mobile/addresses`, {
        headers: { 'X-App-Key': 'addr-mobile-key-2026' },
      });
      assert.equal(mobNoBearer.status, 401);

      const mobOk = await fetch(`${baseUrl}/api/mobile/addresses`, {
        headers: {
          'X-App-Key': 'addr-mobile-key-2026',
          Authorization: 'Bearer user-a',
        },
      });
      assert.equal(mobOk.status, 200);
      const mobBody = (await mobOk.json()) as any;
      assert.equal(mobBody.ok, true);
      assert.equal(mobBody.data.length, 1);
      assert.equal(mobBody.data[0].id, addrId);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('rejects invalid coordinates on /api/geo/reverse (400) and normalizes Indian Nominatim + India Post responses', async () => {
    const { createApp } = await import('../server');
    const seenUrls: string[] = [];

    const app = createApp({
      geoFetcher: async (url: string) => {
        seenUrls.push(url);
        if (url.startsWith('https://nominatim.openstreetmap.org/reverse')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              lat: '22.5726',
              lon: '88.3639',
              display_name: 'College Street, Bowbazar, Kolkata, West Bengal, 700073, India',
              address: {
                road: 'College Street',
                suburb: 'Bowbazar',
                city: 'Kolkata',
                state: 'West Bengal',
                postcode: '700073',
                country_code: 'in',
              },
            }),
          };
        }
        if (url.startsWith('https://api.postalpincode.in/pincode/700073')) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                Status: 'Success',
                PostOffice: [{ District: 'Kolkata', State: 'West Bengal' }],
              },
            ],
          };
        }
        if (url.startsWith('https://nominatim.openstreetmap.org/search')) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                lat: '22.5797',
                lon: '88.4310',
                display_name: 'Salt Lake Sector V, Bidhannagar, Kolkata, West Bengal, 700091, India',
                address: {
                  suburb: 'Salt Lake Sector V',
                  city: 'Bidhannagar',
                  state: 'West Bengal',
                  postcode: '700091',
                  country_code: 'in',
                },
              },
            ],
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Out-of-range lat -> 400
      const badLat = await fetch(`${baseUrl}/api/geo/reverse?lat=999&lng=88.36`);
      assert.equal(badLat.status, 400);

      // 2. Non-numeric lng -> 400
      const badLng = await fetch(`${baseUrl}/api/geo/reverse?lat=22.57&lng=abc`);
      assert.equal(badLng.status, 400);

      // 3. Valid reverse lookup normalizes Indian address & calls India Post enrichment
      const okRev = await fetch(`${baseUrl}/api/geo/reverse?lat=22.5726&lng=88.3639`);
      assert.equal(okRev.status, 200);
      const revBody = (await okRev.json()) as any;
      assert.equal(revBody.data.pincode, '700073');
      assert.equal(revBody.data.city, 'Kolkata');
      assert.equal(revBody.data.state, 'West Bengal');
      assert.equal(revBody.data.addressLine2, 'College Street, Bowbazar');
      assert.ok(seenUrls.some((u) => u.startsWith('https://api.postalpincode.in/pincode/700073')));

      // 4. Short search query -> 400
      const badSearch = await fetch(`${baseUrl}/api/geo/search?q=a`);
      assert.equal(badSearch.status, 400);

      // 5. Valid search returns normalized suggestions
      const okSearch = await fetch(`${baseUrl}/api/geo/search?q=Salt%20Lake`);
      assert.equal(okSearch.status, 200);
      const searchBody = (await okSearch.json()) as any;
      assert.equal(searchBody.results.length, 1);
      assert.equal(searchBody.results[0].pincode, '700091');
      assert.equal(searchBody.results[0].city, 'Bidhannagar');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('V4 Dual Storefront Catalog & Mobile API Parity', () => {
  it('classifies kits vs parts accurately, omits empty categories, and extracts specs', async () => {
    const { classifyCatalog, extractProductSpecs, resolveProductType } = await import('../src/utils/catalog');
    const { shouldShowMiniCart } = await import('../src/utils/storefront');

    const rawProducts = [
      {
        id: 'prod-part-1',
        name: 'ESP32 DevKit V1',
        slug: 'esp32-devkit-v1',
        description: '3.3V Wi-Fi and Bluetooth USB-C microcontroller',
        price: 399,
        stock: 15,
        status: 'published' as const,
        categoryId: 'cat-mcu',
        categoryName: 'Microcontrollers',
        productType: 'part' as const,
        specs: ['3.3V', 'Wi-Fi', 'USB-C'],
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 'prod-kit-1',
        name: 'Smart Irrigation Starter Kit',
        slug: 'smart-irrigation-kit',
        description: 'Complete soil moisture pump kit',
        price: 1499,
        stock: 8,
        status: 'published' as const,
        categoryId: 'cat-iot',
        categoryName: 'IoT Kits',
        product_type: 'kit' as const,
        linkedProjectSlug: 'smart-irrigation-lab',
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-10-02T00:00:00Z',
      },
      {
        id: 'prod-draft-hidden',
        name: 'Draft Sensor',
        slug: 'draft-sensor',
        description: 'Draft',
        price: 99,
        stock: 5,
        status: 'draft' as const,
        categoryId: 'cat-empty',
        categoryName: 'Empty Cat',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ];

    const rawProjects = [
      {
        id: 'proj-radar',
        title: 'Ultrasonic Radar Scanner',
        slug: 'ultrasonic-radar',
        description: 'Build an Arduino radar sonar scanner',
        status: 'published' as const,
        difficulty: 'Beginner' as const,
        category: 'Robotics',
        skills: ['Arduino', 'Servo'],
        createdAt: '2026-10-03T00:00:00Z',
        updatedAt: '2026-10-03T00:00:00Z',
      },
    ];

    const rawCategories = [
      { id: 'cat-mcu', name: 'Microcontrollers', slug: 'microcontrollers', createdAt: '' },
      { id: 'cat-empty', name: 'Empty Cat', slug: 'empty-cat', createdAt: '' },
    ];

    assert.equal(resolveProductType(rawProducts[0]), 'part');
    assert.equal(resolveProductType(rawProducts[1]), 'kit');
    assert.deepEqual(extractProductSpecs(rawProducts[0], 2), ['3.3V', 'Wi-Fi']);

    const classified = classifyCatalog(rawProducts as any, rawProjects as any, rawCategories as any);
    assert.equal(classified.parts.length, 1);
    assert.equal(classified.parts[0].id, 'prod-part-1');
    assert.equal(classified.kits.length, 2);
    assert.equal(classified.partCategories.length, 1);
    assert.equal(classified.partCategories[0].name, 'Microcontrollers');
    assert.ok(!classified.partCategories.some((c) => c.name === 'Empty Cat'));

    assert.equal(shouldShowMiniCart('/'), true);
    assert.equal(shouldShowMiniCart('/kits'), true);
    assert.equal(shouldShowMiniCart('/parts'), true);
    assert.equal(shouldShowMiniCart('/shop'), true);
    assert.equal(shouldShowMiniCart('/checkout'), false);
    assert.equal(shouldShowMiniCart('/cart'), false);
  });

  it('persists product_type in STORE_POLICIES.products and serves kits/parts parity in /api/mobile/catalog', async () => {
    const { STORE_POLICIES, rowToDocument } = await import('../server/lib/storePolicy');
    const { createApp } = await import('../server');

    const cols = STORE_POLICIES.products.toColumns!('p-1', {
      name: 'Arduino Rover Kit',
      slug: 'arduino-rover-kit',
      price: 1299,
      productType: 'kit',
      linkedProjectSlug: 'arduino-rover',
    });
    assert.equal(cols.product_type, 'kit');
    assert.equal((cols.data as any).product_type, 'kit');

    const hydrated = rowToDocument({
      id: 'p-1',
      slug: 'arduino-rover-kit',
      name: 'Arduino Rover Kit',
      price: 1299,
      product_type: 'kit',
      data: { name: 'Arduino Rover Kit' },
    });
    assert.equal(hydrated.product_type, 'kit');
    assert.equal(hydrated.productType, 'kit');

    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'v4-catalog-test-key';

    const app = createApp({
      mobileCatalogFetcher: async () => ({
        products: [
          {
            id: 'prod-1',
            name: 'DHT11 Sensor',
            slug: 'dht11',
            price: 89,
            stock: 20,
            status: 'published',
            product_type: 'part',
          },
          {
            id: 'prod-2',
            name: 'IoT Weather Kit',
            slug: 'iot-weather-kit',
            price: 1199,
            stock: 6,
            status: 'published',
            productType: 'kit',
          },
        ],
        projects: [
          {
            id: 'proj-1',
            title: 'Bluetooth Car',
            slug: 'bluetooth-car',
            status: 'published',
          },
        ],
        categories: [
          { id: 'c1', name: 'Sensors', slug: 'sensors' },
        ],
      }),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/mobile/catalog`, {
        headers: { 'X-App-Key': 'v4-catalog-test-key' },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as any;
      assert.equal(body.ok, true);
      // Preserved legacy arrays
      assert.equal(body.data.products.length, 2);
      assert.equal(body.data.projects.length, 1);
      assert.equal(body.data.categories.length, 1);
      // New V4 pre-classified arrays
      assert.equal(body.data.parts.length, 1);
      assert.equal(body.data.parts[0].id, 'prod-1');
      assert.equal(body.data.kits.length, 2);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('V7: Strict Kit-Only Digital Lab Unlock, Storage Validation & Notification/Upload Auth Guards', () => {
  it('strictly unlocks Digital Lab only for valid kit items and never for spare parts', () => {
    const sparePartOrder = {
      items: [
        {
          productId: 'p-1',
          productName: 'HC-SR04 Ultrasonic Sensor',
          productSlug: 'hc-sr04-sensor',
          productType: 'part',
          itemType: 'part',
          projectSlug: null,
          linkedProjectSlug: null,
          projectId: null,
        },
        {
          productId: 'p-2',
          productName: 'ESP32 DevKit Board',
          productSlug: 'esp32-devkit',
          product_type: 'part',
          // Accidental self-slug copy on a spare part must NOT unlock a Digital Lab
          linkedProjectSlug: 'esp32-devkit',
          projectId: null,
        },
      ],
    };

    assert.equal(orderHasDigitalLab(sparePartOrder), false);
    assert.deepEqual(getOrderDigitalLabSlugs(sparePartOrder), []);
    assert.equal(getOrderItemDigitalLabSlug(sparePartOrder.items[0]), null);
    assert.equal(getOrderItemDigitalLabSlug(sparePartOrder.items[1]), null);

    const mixedOrder = {
      items: [
        sparePartOrder.items[0],
        {
          productId: 'k-1',
          productName: 'Smart Irrigation Kit',
          productSlug: 'smart-irrigation-kit',
          productType: 'kit',
          itemType: 'project',
          linkedProjectSlug: 'esp32-smart-irrigation',
        },
        {
          productId: 'k-dup',
          productName: 'Smart Irrigation Kit Copy',
          productSlug: 'smart-irrigation-kit',
          productType: 'kit',
          project_slug: 'esp32-smart-irrigation',
        },
        {
          productId: 'k-invalid',
          productName: 'Bad Slug Kit',
          productSlug: 'bad',
          linkedProjectSlug: 'n/a',
        },
      ],
    };

    assert.equal(orderHasDigitalLab(mixedOrder), true);
    assert.deepEqual(getOrderDigitalLabSlugs(mixedOrder), ['esp32-smart-irrigation']);
  });

  it('validates image MIME types, size limits, folder allowlist, and blocks path traversal', () => {
    const ok = validateImageUploadInput({
      contentType: 'image/webp',
      bufferLength: 1024,
      fileName: 'sensor.webp',
    });
    assert.equal(ok.ok, true);

    const badMime = validateImageUploadInput({
      contentType: 'application/pdf',
      bufferLength: 1024,
      fileName: 'invoice.pdf',
    });
    assert.equal(badMime.ok, false);

    const tooBig = validateImageUploadInput({
      contentType: 'image/png',
      bufferLength: 6 * 1024 * 1024,
      fileName: 'huge.png',
    });
    assert.equal(tooBig.ok, false);

    assert.equal(sanitizeUploadFolder('kits'), 'kits');
    assert.equal(sanitizeUploadFolder('../evil'), 'misc');

    assert.equal(extractCatalogObjectPath('../secret/key.txt'), null);
    assert.equal(
      extractCatalogObjectPath('https://xyz.supabase.co/storage/v1/object/public/catalog-media/products/abc.webp'),
      'products/abc.webp'
    );
    assert.equal(
      extractCatalogObjectPath('https://xyz.supabase.co/storage/v1/object/public/catalog-media/../../etc/passwd'),
      null
    );
  });

  it('enforces auth guards on /api/notifications, /api/mobile/notifications, /api/admin/upload, and broadcast', async () => {
    const { createApp } = await import('../server');
    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'v7-notif-test-key';

    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'student-token') {
          return { uid: 'uid-student', email: 'student@example.com', admin: false } as any;
        }
        if (token === 'admin-token') {
          return { uid: 'uid-admin', email: 'admin@example.com', admin: true } as any;
        }
        throw new Error('Unauthorized');
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Web notifications require Bearer auth
      assert.equal((await fetch(`${baseUrl}/api/notifications`)).status, 401);
      assert.equal(
        (await fetch(`${baseUrl}/api/notifications/read-all`, { method: 'POST' })).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/notifications/not-a-uuid/read`, {
            method: 'POST',
            headers: { Authorization: 'Bearer student-token' },
          })
        ).status,
        400
      );

      // 2. Mobile notifications require X-App-Key + Bearer
      assert.equal(
        (
          await fetch(`${baseUrl}/api/mobile/notifications`, {
            headers: { 'X-App-Key': 'v7-notif-test-key' },
          })
        ).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/mobile/notifications`, {
            headers: { Authorization: 'Bearer student-token' },
          })
        ).status,
        401
      );

      // 3. Admin upload requires admin role (401 unauth, 403 student, 400 invalid MIME)
      assert.equal(
        (await fetch(`${baseUrl}/api/admin/upload`, { method: 'POST' })).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/admin/upload`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer student-token',
            },
            body: JSON.stringify({ fileBase64: 'YWJj', contentType: 'image/png', fileName: 'a.png' }),
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/admin/upload`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer admin-token',
            },
            body: JSON.stringify({
              fileBase64: 'YWJj',
              contentType: 'application/x-sh',
              fileName: 'evil.sh',
            }),
          })
        ).status,
        400
      );

      // 4. Admin broadcast requires admin role
      assert.equal(
        (
          await fetch(`${baseUrl}/api/admin/notifications/broadcast`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer student-token',
            },
            body: JSON.stringify({ target: 'all', title: 'Hi', body: 'World' }),
          })
        ).status,
        403
      );
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Production SEO, Domain Lock & AI Search Endpoints', () => {
  it('locks getCanonicalSiteUrl() to https://www.craftolearn.in and ignores .vercel.app or localhost overrides', async () => {
    const { getCanonicalSiteUrl, normalizeCanonicalSiteUrl } = await import('../server/lib/siteUrl');
    const prevSiteUrl = process.env.SITE_URL;
    const prevAppUrl = process.env.APP_URL;
    const prevViteSiteUrl = process.env.VITE_SITE_URL;

    try {
      assert.equal(
        normalizeCanonicalSiteUrl('https://preview-123.vercel.app/'),
        'https://www.craftolearn.in'
      );
      assert.equal(normalizeCanonicalSiteUrl('http://localhost:3000'), 'https://www.craftolearn.in');
      assert.equal(normalizeCanonicalSiteUrl('http://craftolearn.in/'), 'https://www.craftolearn.in');
      assert.equal(normalizeCanonicalSiteUrl('https://www.craftolearn.in/'), 'https://www.craftolearn.in');

      process.env.SITE_URL = 'https://staging-demo.vercel.app';
      delete process.env.APP_URL;
      delete process.env.VITE_SITE_URL;
      assert.equal(getCanonicalSiteUrl(), 'https://www.craftolearn.in');
    } finally {
      if (prevSiteUrl === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = prevSiteUrl;
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      if (prevViteSiteUrl === undefined) delete process.env.VITE_SITE_URL;
      else process.env.VITE_SITE_URL = prevViteSiteUrl;
    }
  });

  it('deduplicates sitemap slugs strictly under /product/:slug and includes xmlns:image without .vercel.app', async () => {
    const { buildSitemapXml } = await import('../server/lib/seoHtml');
    const xml = buildSitemapXml({
      baseUrl: 'https://preview.vercel.app',
      products: [
        { slug: 'esp32-rover', title: 'ESP32 Rover', image: 'https://cdn.craftolearn.in/rover.jpg' },
        { slug: 'esp32-rover', title: 'Duplicate Rover', image: 'https://cdn.craftolearn.in/dup.jpg' },
      ],
      projects: [
        { slug: 'smart-plant', title: 'Smart Plant', image: '/brand/og-cover.png' },
      ],
    });
    assert.ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
    assert.ok(!xml.includes('.vercel.app'));
    assert.ok(!xml.includes('/products/'));
    assert.equal((xml.match(/https:\/\/www\.craftolearn\.in\/product\/esp32-rover/g) || []).length, 1);
    assert.ok(xml.includes('<image:loc>https://cdn.craftolearn.in/rover.jpg</image:loc>'));
    assert.ok(xml.includes('<image:loc>https://www.craftolearn.in/brand/og-cover.png</image:loc>'));
  });

  it('serves locked /sitemap.xml, /robots.txt, /llms.txt, crawler HTML meta, and *.vercel.app X-Robots-Tag', async () => {
    const http = await import('node:http');
    const { createApp } = await import('../server');
    const prevSiteUrl = process.env.SITE_URL;
    const prevAppUrl = process.env.APP_URL;
    process.env.SITE_URL = 'https://unrealproject.vercel.app';
    process.env.APP_URL = 'https://unrealproject.vercel.app';

    const app = createApp({ enableHtmlMetaRoutes: true });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. /sitemap.xml
      const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      assert.match(sitemapRes.headers.get('content-type') || '', /application\/xml/i);
      const xml = await sitemapRes.text();
      assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
      assert.ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
      assert.match(xml, /<\/urlset>\s*$/);
      assert.ok(!xml.includes('.vercel.app'));
      assert.ok(!xml.includes('/products/'));
      assert.ok(xml.includes('<loc>https://www.craftolearn.in/</loc>'));
      assert.ok(xml.includes('<loc>https://www.craftolearn.in/kits</loc>'));
      assert.ok(xml.includes('<loc>https://www.craftolearn.in/parts</loc>'));
      assert.ok(xml.includes('<loc>https://www.craftolearn.in/about</loc>'));
      assert.ok(xml.includes('<loc>https://www.craftolearn.in/faq</loc>'));

      // 2. /robots.txt
      const robotsRes = await fetch(`${baseUrl}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      assert.match(robotsRes.headers.get('content-type') || '', /text\/plain/i);
      const robots = await robotsRes.text();
      assert.ok(robots.includes('Allow: /assets/'));
      assert.ok(robots.includes('Allow: /brand/'));
      assert.ok(robots.includes('Disallow: /api/'));
      assert.ok(robots.includes('Disallow: /admin'));
      assert.ok(robots.includes('Disallow: /checkout'));
      assert.ok(robots.includes('Disallow: /account'));
      assert.ok(robots.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));

      // 3. /llms.txt
      const llmsRes = await fetch(`${baseUrl}/llms.txt`);
      assert.equal(llmsRes.status, 200);
      const llmsText = await llmsRes.text();
      assert.ok(llmsText.includes('https://www.craftolearn.in'));
      assert.ok(llmsText.includes('/kits'));
      assert.ok(llmsText.includes('/parts'));

      // 4. Crawler dynamic HTML meta injection for /kits
      const kitsHtmlRes = await fetch(`${baseUrl}/kits`);
      assert.equal(kitsHtmlRes.status, 200);
      const kitsHtml = await kitsHtmlRes.text();
      assert.ok(kitsHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/kits" />'));
      assert.ok(kitsHtml.includes('hreflang="en-in"'));
      assert.ok(kitsHtml.includes('Complete Project Kits'));

      // 5. Request with Host: unrealproject.vercel.app receives X-Robots-Tag: noindex, nofollow
      const vercelHeaderResult = await new Promise<{ statusCode: number; xRobotsTag: string | undefined }>((resolve, reject) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path: '/kits',
            method: 'GET',
            headers: {
              Host: 'unrealproject.vercel.app',
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => {
              resolve({
                statusCode: res.statusCode || 0,
                xRobotsTag: res.headers['x-robots-tag'] as string | undefined,
              });
            });
          }
        );
        req.on('error', reject);
        req.end();
      });
      assert.equal(vercelHeaderResult.statusCode, 200);
      assert.equal(vercelHeaderResult.xRobotsTag, 'noindex, nofollow');
    } finally {
      if (prevSiteUrl === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = prevSiteUrl;
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('FCM HTTP v1 Push Sender & Mobile Device Token Endpoints', () => {
  it('parses raw and base64 FCM_SERVICE_ACCOUNT_JSON and signs valid RS256 OAuth2 JWTs', async () => {
    const {
      clearFcmTokenCache,
      createServiceAccountJwt,
      parseFcmServiceAccount,
      resolvePushChannelId,
    } = await import('../server/lib/push');

    const prevSa = process.env.FCM_SERVICE_ACCOUNT_JSON;
    try {
      clearFcmTokenCache();
      delete process.env.FCM_SERVICE_ACCOUNT_JSON;
      assert.equal(parseFcmServiceAccount(), null);

      const { privateKey, publicKey } = nodeCrypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });

      const saObj = {
        project_id: 'craftolearn-fcm-test',
        client_email: 'fcm-sender@craftolearn-fcm-test.iam.gserviceaccount.com',
        private_key: privateKey,
        token_uri: 'https://oauth2.googleapis.com/token',
      };

      const rawJson = JSON.stringify(saObj);
      process.env.FCM_SERVICE_ACCOUNT_JSON = rawJson;
      const parsedRaw = parseFcmServiceAccount();
      assert.ok(parsedRaw);
      assert.equal(parsedRaw.project_id, 'craftolearn-fcm-test');

      process.env.FCM_SERVICE_ACCOUNT_JSON = Buffer.from(rawJson, 'utf8').toString('base64');
      const parsedBase64 = parseFcmServiceAccount();
      assert.ok(parsedBase64);
      assert.equal(parsedBase64.client_email, saObj.client_email);

      const jwt = createServiceAccountJwt(parsedBase64, 1_700_000_000);
      const parts = jwt.split('.');
      assert.equal(parts.length, 3);
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      assert.equal(header.alg, 'RS256');
      assert.equal(claims.iss, saObj.client_email);
      assert.equal(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');
      assert.equal(claims.exp, 1_700_003_600);

      const verifier = nodeCrypto.createVerify('RSA-SHA256');
      verifier.update(`${parts[0]}.${parts[1]}`, 'utf8');
      assert.equal(verifier.verify(publicKey, parts[2], 'base64url'), true);

      assert.equal(resolvePushChannelId('payment', true), 'craftolearn_admin_high');
      assert.equal(resolvePushChannelId('payment', false), 'craftolearn_orders_high');
      assert.equal(resolvePushChannelId('shipping', false), 'craftolearn_shipments');
      assert.equal(resolvePushChannelId('promo', false), 'craftolearn_offers');
    } finally {
      clearFcmTokenCache();
      if (prevSa === undefined) delete process.env.FCM_SERVICE_ACCOUNT_JSON;
      else process.env.FCM_SERVICE_ACCOUNT_JSON = prevSa;
    }
  });

  it('caches OAuth2 access tokens, sends exact FCM HTTP v1 payloads, and prunes dead UNREGISTERED/INVALID_ARGUMENT tokens', async () => {
    const { clearFcmTokenCache, sendPushToTokens } = await import('../server/lib/push');

    const prevSa = process.env.FCM_SERVICE_ACCOUNT_JSON;
    const origFetch = globalThis.fetch;

    try {
      clearFcmTokenCache();
      const { privateKey } = nodeCrypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });

      process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
        project_id: 'craftolearn-prod',
        client_email: 'push@craftolearn-prod.iam.gserviceaccount.com',
        private_key: privateKey,
      });

      let oauthRequests = 0;
      const fcmRequests: Array<{ url: string; headers: any; body: any }> = [];

      globalThis.fetch = (async (input: any, init?: any) => {
        const url = String(input);
        if (url === 'https://oauth2.googleapis.com/token') {
          oauthRequests += 1;
          return new Response(
            JSON.stringify({ access_token: 'mock-oauth-access-token', expires_in: 3600 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (url === 'https://fcm.googleapis.com/v1/projects/craftolearn-prod/messages:send') {
          const parsedBody = JSON.parse(String(init?.body || '{}'));
          fcmRequests.push({ url, headers: init?.headers || {}, body: parsedBody });
          const targetToken = parsedBody?.message?.token;

          if (targetToken === 'token-dead-unregistered') {
            return new Response(
              JSON.stringify({
                error: {
                  code: 404,
                  status: 'NOT_FOUND',
                  details: [{ errorCode: 'UNREGISTERED' }],
                },
              }),
              { status: 404, headers: { 'Content-Type': 'application/json' } }
            );
          }

          if (targetToken === 'token-dead-invalid') {
            return new Response(
              JSON.stringify({
                error: {
                  code: 400,
                  status: 'INVALID_ARGUMENT',
                  message: 'The registration token is not a valid FCM registration token',
                },
              }),
              { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
          }

          return new Response(JSON.stringify({ name: 'projects/craftolearn-prod/messages/msg-1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        throw new Error(`Unexpected fetch URL in FCM test: ${url}`);
      }) as any;

      const deletedTokenBatches: string[][] = [];
      const mockSupabase = {
        from(table: string) {
          assert.equal(table, 'user_device_tokens');
          return {
            delete() {
              return {
                async in(col: string, values: string[]) {
                  assert.equal(col, 'fcm_token');
                  deletedTokenBatches.push(values);
                  return { error: null };
                },
              };
            },
          };
        },
      } as any;

      const result1 = await sendPushToTokens(
        ['token-healthy-1', 'token-dead-unregistered', 'token-dead-invalid'],
        {
          title: 'Order #CL-9001 Shipped!',
          body: 'Dispatched via Delhivery · AWB: DL123456',
          type: 'shipping',
          orderId: 'CL-9001',
          actionUrl: '/orders/CL-9001',
          channelId: 'craftolearn_shipments',
          isAdmin: false,
          notificationId: 'notif-abc-123',
        },
        { supabase: mockSupabase }
      );

      assert.equal(result1.configured, true);
      assert.equal(result1.attempted, 3);
      assert.equal(result1.sent, 1);
      assert.equal(result1.failed, 2);
      assert.deepEqual(result1.prunedTokens.sort(), [
        'token-dead-invalid',
        'token-dead-unregistered',
      ]);
      assert.equal(deletedTokenBatches.length, 1);
      assert.deepEqual(deletedTokenBatches[0].sort(), [
        'token-dead-invalid',
        'token-dead-unregistered',
      ]);

      // Verify exact FCM HTTP v1 payload structure
      const sampleReq = fcmRequests.find((r) => r.body?.message?.token === 'token-healthy-1');
      assert.ok(sampleReq);
      assert.equal(sampleReq.headers.Authorization, 'Bearer mock-oauth-access-token');
      assert.deepEqual(sampleReq.body.message.notification, {
        title: 'Order #CL-9001 Shipped!',
        body: 'Dispatched via Delhivery · AWB: DL123456',
      });
      assert.deepEqual(sampleReq.body.message.data, {
        type: 'shipping',
        orderId: 'CL-9001',
        actionUrl: '/orders/CL-9001',
        channelId: 'craftolearn_shipments',
        isAdmin: 'false',
        notificationId: 'notif-abc-123',
      });
      assert.equal(sampleReq.body.message.android.priority, 'HIGH');
      assert.equal(sampleReq.body.message.android.notification.channel_id, 'craftolearn_shipments');

      // Second send must reuse cached OAuth2 token
      await sendPushToTokens(
        ['token-healthy-1'],
        {
          title: 'New Paid Order #CL-9002',
          body: 'Kit order verified.',
          type: 'payment',
          orderId: 'CL-9002',
          actionUrl: '/admin/orders',
          channelId: 'craftolearn_admin_high',
          isAdmin: true,
        },
        { supabase: mockSupabase }
      );
      assert.equal(oauthRequests, 1);
    } finally {
      globalThis.fetch = origFetch;
      clearFcmTokenCache();
      if (prevSa === undefined) delete process.env.FCM_SERVICE_ACCOUNT_JSON;
      else process.env.FCM_SERVICE_ACCOUNT_JSON = prevSa;
    }
  });

  it('enforces X-App-Key + Bearer auth and server-side admin role checks on /api/mobile/devices/register & unregister', async () => {
    const express = (await import('express')).default;
    const { createMobileRouter } = await import('../server/lib/mobileRouter');

    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'mobile-fcm-test-key';

    const storedTokens = new Map<string, any>();
    const deviceStore = {
      async isUserAdmin(userId: string) {
        return userId === 'uid-admin-1';
      },
      async upsertDeviceToken(record: any) {
        storedTokens.set(record.fcm_token, record);
      },
      async deleteDeviceToken(userId: string, fcmToken: string) {
        const existing = storedTokens.get(fcmToken);
        if (existing && existing.user_id === userId) {
          storedTokens.delete(fcmToken);
        }
      },
    };

    const app = express();
    app.use(express.json());
    app.use(
      '/api/mobile',
      createMobileRouter(
        async (token: string) => {
          if (token === 'student-token') {
            return { uid: 'uid-student-1', email: 'student@craftolearn.in', admin: false };
          }
          if (token === 'admin-token') {
            return { uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true };
          }
          throw new Error('Unauthorized');
        },
        { deviceStore }
      )
    );

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // Missing X-App-Key -> 401
      const noKeyRes = await fetch(`${baseUrl}/api/mobile/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer student-token',
        },
        body: JSON.stringify({ fcmToken: 'fcm-token-student-123456' }),
      });
      assert.equal(noKeyRes.status, 401);

      // Missing Bearer -> 401
      const noAuthRes = await fetch(`${baseUrl}/api/mobile/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
        },
        body: JSON.stringify({ fcmToken: 'fcm-token-student-123456' }),
      });
      assert.equal(noAuthRes.status, 401);

      // Invalid short token -> 400
      const badTokenRes = await fetch(`${baseUrl}/api/mobile/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
          Authorization: 'Bearer student-token',
        },
        body: JSON.stringify({ fcmToken: 'short' }),
      });
      assert.equal(badTokenRes.status, 400);

      // Student cannot spoof isAdmin: true in request body
      const studentRegRes = await fetch(`${baseUrl}/api/mobile/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
          'X-App-Version-Code': '9',
          Authorization: 'Bearer student-token',
        },
        body: JSON.stringify({
          fcmToken: 'fcm-student-device-token-abcdef',
          platform: 'android',
          appVersion: '7.1.0',
          isAdmin: true,
        }),
      });
      assert.equal(studentRegRes.status, 200);
      const studentJson = await studentRegRes.json();
      assert.deepEqual(studentJson, {
        ok: true,
        data: { registered: true, isAdmin: false },
      });
      assert.equal(storedTokens.get('fcm-student-device-token-abcdef')?.is_admin, false);

      // Admin registration sets isAdmin: true on server
      const adminRegRes = await fetch(`${baseUrl}/api/mobile/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({
          fcmToken: 'fcm-admin-device-token-xyz123',
          platform: 'android',
        }),
      });
      assert.equal(adminRegRes.status, 200);
      const adminJson = await adminRegRes.json();
      assert.deepEqual(adminJson, {
        ok: true,
        data: { registered: true, isAdmin: true },
      });
      assert.equal(storedTokens.get('fcm-admin-device-token-xyz123')?.is_admin, true);

      // Student cannot unregister admin's token
      const crossUnregRes = await fetch(`${baseUrl}/api/mobile/devices/unregister`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
          Authorization: 'Bearer student-token',
        },
        body: JSON.stringify({ fcmToken: 'fcm-admin-device-token-xyz123' }),
      });
      assert.equal(crossUnregRes.status, 200);
      assert.ok(storedTokens.has('fcm-admin-device-token-xyz123'));

      // Student unregisters own token on logout
      const unregRes = await fetch(`${baseUrl}/api/mobile/devices/unregister`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'mobile-fcm-test-key',
          Authorization: 'Bearer student-token',
        },
        body: JSON.stringify({ fcmToken: 'fcm-student-device-token-abcdef' }),
      });
      assert.equal(unregRes.status, 200);
      assert.deepEqual(await unregRes.json(), { ok: true, data: { unregistered: true } });
      assert.equal(storedTokens.has('fcm-student-device-token-abcdef'), false);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('V7.2 SEO & Organic Growth Engine', () => {
  it('enforces 301 redirects, staging noindex, Merchant XML feed, dynamic llms.txt, sitemap, robots, and semantic crawler HTML', async () => {
    const { createApp } = await import('../server');
    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'kit-1',
            slug: 'ultrasonic-radar-kit',
            name: 'Ultrasonic Radar & Sonar Kit',
            shortDescription: 'Arduino Uno & HC-SR04 radar scanner kit with Digital Lab.',
            description: 'Complete Arduino Uno & HC-SR04 ultrasonic radar kit for science fairs.',
            category: 'Arduino Kits',
            productType: 'kit',
            price: 1299,
            compareAtPrice: 1599,
            stock: 10,
            image: 'https://www.craftolearn.in/brand/og-cover.png',
            sku: 'CL-RADAR-01',
            updatedAt: '2026-12-20T00:00:00Z',
            projectId: 'proj-radar',
          },
          {
            id: 'part-1',
            slug: 'hc-sr04-ultrasonic-sensor',
            name: 'HC-SR04 Ultrasonic Sensor',
            shortDescription: 'Distance sensor module 2cm-400cm.',
            description: 'Bench-tested ultrasonic distance sensor.',
            category: 'Sensors',
            productType: 'part',
            price: 75,
            stock: 50,
            image: '/brand/og-cover.png',
            sku: 'CL-SENS-01',
            updatedAt: '2026-12-21T00:00:00Z',
          },
        ],
        projects: [
          {
            id: 'proj-radar',
            slug: 'ultrasonic-radar',
            title: 'Ultrasonic Radar Scanner',
            shortDescription: 'Build an Arduino radar sonar scanner with servo sweep.',
            description: 'Step-by-step Arduino ultrasonic radar build guide.',
            category: 'Robotics',
            difficulty: 'Beginner',
            image: 'https://www.craftolearn.in/brand/og-cover.png',
            updatedAt: '2026-12-22T00:00:00Z',
            components: [
              { name: 'Arduino Uno', quantity: 1 },
              { name: 'HC-SR04 Ultrasonic Sensor', quantity: 1 },
            ],
            faqs: [
              { question: 'Does it need soldering?', answer: 'No soldering required.' },
            ],
          },
        ],
      }),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. 301 Redirects
      const redirectChecks: Array<[string, string]> = [
        ['/product', '/shop'],
        ['/products', '/shop'],
        ['/kit', '/kits'],
        ['/part', '/parts'],
        ['/components', '/parts'],
        ['/guide', '/guides'],
        ['/kits/', '/kits'],
      ];
      for (const [fromPath, expectedLocation] of redirectChecks) {
        const res = await fetch(`${baseUrl}${fromPath}`, { redirect: 'manual' });
        assert.equal(res.status, 301, `Expected 301 for ${fromPath}`);
        assert.equal(res.headers.get('location'), expectedLocation, `Expected Location ${expectedLocation} for ${fromPath}`);
      }

      // 2. Staging host X-Robots-Tag: noindex, nofollow
      const vercelRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Host: 'unrealproject.vercel.app' },
      });
      assert.equal(vercelRes.headers.get('x-robots-tag'), 'noindex, nofollow');

      const otherHostRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Host: 'staging.example.org' },
      });
      assert.equal(otherHostRes.headers.get('x-robots-tag'), 'noindex, nofollow');

      // 3. sitemap.xml
      const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/kits/arduino'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/parts/sensors'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/guides'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/guides/ultrasonic-radar'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/product/ultrasonic-radar-kit'));
      assert.ok(!sitemapXml.includes('unrealproject.vercel.app'));

      // 4. robots.txt
      const robotsRes = await fetch(`${baseUrl}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      const robotsTxt = await robotsRes.text();
      assert.ok(robotsTxt.includes('Allow: /api/feeds/google-merchant.xml'));
      assert.ok(robotsTxt.includes('Allow: /guides'));
      assert.ok(robotsTxt.includes('Allow: /llms.txt'));
      assert.ok(robotsTxt.includes('Disallow: /api/'));
      assert.ok(robotsTxt.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));

      // 5. Google Merchant XML Feed
      const feedRes = await fetch(`${baseUrl}/api/feeds/google-merchant.xml`);
      assert.equal(feedRes.status, 200);
      assert.ok((feedRes.headers.get('content-type') || '').includes('xml'));
      const feedXml = await feedRes.text();
      assert.ok(feedXml.includes('<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">'));
      assert.ok(feedXml.includes('<g:brand>CraftoLearn</g:brand>'));
      assert.ok(feedXml.includes('<g:price>1599.00 INR</g:price>'));
      assert.ok(feedXml.includes('<g:sale_price>1299.00 INR</g:sale_price>'));
      assert.ok(feedXml.includes('<g:price>0.00 INR</g:price>'));
      assert.ok(feedXml.includes('<g:price>49.00 INR</g:price>'));
      assert.ok(!feedXml.includes('unrealproject.vercel.app'));

      // 6. Dynamic llms.txt
      const llmsRes = await fetch(`${baseUrl}/llms.txt`);
      assert.equal(llmsRes.status, 200);
      const llmsTxt = await llmsRes.text();
      assert.ok(llmsTxt.includes('CraftoLearn'));
      assert.ok(llmsTxt.includes('Crafto Learn'));
      assert.ok(llmsTxt.includes('Crafto'));
      assert.ok(llmsTxt.includes('Origlena'));
      assert.ok(llmsTxt.includes('Ultrasonic Radar & Sonar Kit'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/guides/ultrasonic-radar'));
      assert.ok(!/razorpay/i.test(llmsTxt));

      // 7. Crawler HTML fallback for /kits/arduino, /product/:slug, /guides/:slug
      const catHtmlRes = await fetch(`${baseUrl}/kits/arduino`);
      assert.equal(catHtmlRes.status, 200);
      const catHtml = await catHtmlRes.text();
      assert.ok(catHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/kits/arduino" />'));
      assert.ok(catHtml.includes('<h1>Arduino Project Kits for Students &amp; Makers</h1>'));
      assert.ok(catHtml.includes('"@type":"FAQPage"'));
      assert.ok(catHtml.includes('"@type":"ItemList"'));
      assert.ok(catHtml.includes('Crafto Learn'));

      const prodHtmlRes = await fetch(`${baseUrl}/product/ultrasonic-radar-kit`);
      assert.equal(prodHtmlRes.status, 200);
      const prodHtml = await prodHtmlRes.text();
      assert.ok(prodHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/product/ultrasonic-radar-kit" />'));
      assert.ok(prodHtml.includes('Ultrasonic Radar &amp; Sonar Kit'));
      assert.ok(!prodHtml.includes('aggregateRating'), 'Must not fabricate aggregateRating without approved reviews');

      const guideHtmlRes = await fetch(`${baseUrl}/guides/ultrasonic-radar`);
      assert.equal(guideHtmlRes.status, 200);
      const guideHtml = await guideHtmlRes.text();
      assert.ok(guideHtml.includes('"@type":"HowTo"'));
      assert.ok(guideHtml.includes('"@type":"FAQPage"'));
      assert.ok(guideHtml.includes('Arduino Uno'));
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Unified Catalog Sync & Slug Overwrite Protection', () => {
  function createMockCatalogSupabase(seed: { products?: any[]; projects?: any[] }) {
    const tables: Record<string, any[]> = {
      products: (seed.products || []).map((r) => ({ ...r, data: { ...(r.data || {}) } })),
      projects: (seed.projects || []).map((r) => ({ ...r, data: { ...(r.data || {}) } })),
    };

    const makeQuery = (table: string) => {
      let rows = tables[table] || [];
      let op: 'select' | 'update' | 'upsert' | 'insert' = 'select';
      let patchPayload: any = null;
      const filters: Array<(r: any) => boolean> = [];

      const applyFilters = () => rows.filter((r) => filters.every((fn) => fn(r)));

      const execute = () => {
        if (op === 'update') {
          const matched = applyFilters();
          const updated = matched.map((r) => {
            Object.assign(r, patchPayload);
            return { ...r, data: { ...(r.data || {}) } };
          });
          return { data: updated, error: null };
        }
        if (op === 'insert') {
          const payload = patchPayload;
          if (rows.some((r) => r.id === payload.id)) {
            return { data: [], error: { message: 'duplicate key value violates unique constraint' } };
          }
          const next = { ...payload, data: { ...(payload.data || {}) } };
          rows.push(next);
          return { data: [next], error: null };
        }
        if (op === 'upsert') {
          const payload = patchPayload;
          const idx = rows.findIndex((r) => r.id === payload.id);
          const next = { ...payload, data: { ...(payload.data || {}) } };
          if (idx >= 0) rows[idx] = next;
          else rows.push(next);
          return { data: [next], error: null };
        }
        return { data: applyFilters().map((r) => ({ ...r, data: { ...(r.data || {}) } })), error: null };
      };

      const builder: any = {
        select: () => builder,
        eq: (col: string, val: any) => {
          filters.push((r) => String(r[col] ?? '') === String(val ?? ''));
          return builder;
        },
        order: () => builder,
        limit: (n: number) => {
          const res = execute();
          return Promise.resolve({ data: res.data.slice(0, n), error: null });
        },
        update: (payload: any) => {
          op = 'update';
          patchPayload = payload;
          return builder;
        },
        insert: (payload: any) => {
          op = 'insert';
          patchPayload = payload;
          return builder;
        },
        upsert: (payload: any) => {
          op = 'upsert';
          patchPayload = payload;
          return builder;
        },
        maybeSingle: () => {
          const res = execute();
          return Promise.resolve({ data: res.data[0] || null, error: null });
        },
        single: () => {
          const res = execute();
          if (!res.data[0]) return Promise.resolve({ data: null, error: { message: 'Row not found' } });
          return Promise.resolve({ data: res.data[0], error: null });
        },
      };
      return builder;
    };

    return {
      tables,
      from: (table: string) => makeQuery(table),
    };
  }

  it('never overwrites an existing clean SEO slug with a UUID and preserves curriculum JSON fields on kit sync', async () => {
    const kitId = '30000000-0000-4000-8000-000000000001';
    const projId = '40000000-0000-4000-8000-000000000001';

    // 1. resolveEntitySlug never replaces clean SEO slug with UUID
    assert.equal(isUuidString(kitId), true);
    assert.equal(isUuidString('smart-auto-plant-watering-kit'), false);
    assert.equal(
      resolveEntitySlug({
        incomingSlug: kitId,
        existingSlug: 'smart-auto-plant-watering-kit',
        title: 'Smart Auto Plant Watering Kit',
        id: kitId,
      }),
      'smart-auto-plant-watering-kit'
    );
    // Repairs legacy UUID slug from title
    assert.equal(
      resolveEntitySlug({
        incomingSlug: kitId,
        existingSlug: kitId,
        title: 'Smart Auto Plant Watering Kit',
        id: kitId,
      }),
      'smart-auto-plant-watering-kit'
    );
    // rowToDocument prefers non-UUID slug
    const doc = rowToDocument({
      id: kitId,
      slug: 'smart-auto-plant-watering-kit',
      product_type: 'kit',
      data: { slug: kitId, name: 'Smart Auto Plant Watering Kit' },
    });
    assert.equal(doc.slug, 'smart-auto-plant-watering-kit');

    // 2. syncProductKitToProject preserves existing curriculum fields (modules, vivaQuestions, wiringInformation)
    const mockDb = createMockCatalogSupabase({
      products: [
        {
          id: kitId,
          slug: 'smart-auto-plant-watering-kit',
          name: 'Smart Auto Plant Watering Kit v2',
          product_type: 'kit',
          status: 'published',
          price: 1599,
          stock: 7,
          featured: true,
          data: {
            name: 'Smart Auto Plant Watering Kit v2',
            slug: 'smart-auto-plant-watering-kit',
            linkedProjectSlug: 'smart-auto-plant-watering-kit',
            projectSlug: 'smart-auto-plant-watering-kit',
            projectId: projId,
            sku: 'CL-KIT-001',
            price: 1599,
            stock: 7,
          },
        },
      ],
      projects: [
        {
          id: projId,
          slug: 'smart-auto-plant-watering-kit',
          title: 'Smart Auto Plant Watering Kit',
          status: 'published',
          price: 1499,
          stock: 10,
          data: {
            slug: 'smart-auto-plant-watering-kit',
            title: 'Smart Auto Plant Watering Kit',
            productId: kitId,
            modules: [{ id: 'm1', title: 'Soil Moisture Sensor Setup', order: 1, published: true }],
            vivaQuestions: [{ q: 'How does capacitive sensing work?', a: 'Measures dielectric constant.' }],
            wiringInformation: 'Connect AOUT to A0, VCC to 5V, GND to GND.',
          },
        },
      ],
    });

    const built = buildProjectRowFromProductKit(mockDb.tables.products[0], mockDb.tables.projects[0]);
    assert.equal(built.columns.slug, 'smart-auto-plant-watering-kit');
    assert.equal(built.columns.price, 1599);
    assert.equal(built.columns.stock, 7);
    assert.equal(built.columns.data.modules.length, 1);
    assert.equal(built.columns.data.vivaQuestions.length, 1);
    assert.equal(built.columns.data.wiringInformation, 'Connect AOUT to A0, VCC to 5V, GND to GND.');

    const syncRes = await syncProductKitToProject(mockDb, mockDb.tables.products[0]);
    assert.ok(syncRes);
    assert.equal(syncRes.action, 'updated');
    assert.equal(syncRes.projectId, projId);
    assert.equal(syncRes.slug, 'smart-auto-plant-watering-kit');
    assert.equal(mockDb.tables.projects[0].price, 1599);
    assert.equal(mockDb.tables.projects[0].stock, 7);
    assert.equal(mockDb.tables.projects[0].data.modules.length, 1);
    assert.equal(mockDb.tables.projects[0].data.vivaQuestions.length, 1);
  });

  it('protects /api/admin/catalog/* (401/403), lists draft+published kits only, syncs idempotently, and skips parts', async () => {
    const kitPubId = '30000000-0000-4000-8000-000000000001';
    const kitDraftId = '30000000-0000-4000-8000-000000000002';
    const partId = '30000000-0000-4000-8000-000000000004';

    const mockDb = createMockCatalogSupabase({
      products: [
        {
          id: kitPubId,
          slug: 'smart-auto-plant-watering-kit',
          name: 'Smart Auto Plant Watering Kit',
          product_type: 'kit',
          status: 'published',
          price: 1499,
          stock: 10,
          data: {
            name: 'Smart Auto Plant Watering Kit',
            slug: 'smart-auto-plant-watering-kit',
            sku: 'CL-KIT-001',
            linkedProjectSlug: 'smart-auto-plant-watering-kit',
            projectSlug: 'smart-auto-plant-watering-kit',
          },
        },
        {
          id: kitDraftId,
          slug: 'arduino-ultrasonic-radar-kit',
          name: 'Arduino Ultrasonic Radar Kit',
          product_type: 'kit',
          status: 'draft',
          price: 1199,
          stock: 10,
          data: {
            name: 'Arduino Ultrasonic Radar Kit',
            slug: 'arduino-ultrasonic-radar-kit',
            sku: 'CL-KIT-002',
            linkedProjectSlug: 'arduino-ultrasonic-radar-kit',
            projectSlug: 'arduino-ultrasonic-radar-kit',
          },
        },
        {
          id: partId,
          slug: 'hc-sr04-sensor',
          name: 'HC-SR04 Ultrasonic Sensor',
          product_type: 'part',
          status: 'published',
          price: 500,
          stock: 10,
          data: {
            name: 'HC-SR04 Ultrasonic Sensor',
            slug: 'hc-sr04-sensor',
            sku: 'CL-PRT-001',
            linkedProjectSlug: null,
            projectSlug: null,
          },
        },
      ],
      projects: [],
    });

    const { createApp } = await import('../server');
    const app = createApp({
      adminCatalogSupabase: mockDb,
      verifyToken: async (token: string) => {
        if (token === 'student-token') return { uid: 'u1', email: 's@example.com', admin: false } as any;
        if (token === 'admin-token') return { uid: 'a1', email: 'a@example.com', admin: true } as any;
        throw new Error('Invalid token');
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // Auth guards
      assert.equal((await fetch(`${baseUrl}/api/admin/catalog/kits`)).status, 401);
      assert.equal(
        (await fetch(`${baseUrl}/api/admin/catalog/kits`, { headers: { Authorization: 'Bearer student-token' } })).status,
        403
      );
      assert.equal((await fetch(`${baseUrl}/api/admin/catalog/sync-kits`, { method: 'POST' })).status, 401);
      assert.equal(
        (await fetch(`${baseUrl}/api/admin/catalog/sync-kits`, { method: 'POST', headers: { Authorization: 'Bearer student-token' } })).status,
        403
      );

      // Admin GET /api/admin/catalog/kits returns draft + published kits, excludes parts
      const listRes = await fetch(`${baseUrl}/api/admin/catalog/kits`, {
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as any;
      assert.equal(listJson.ok, true);
      assert.equal(listJson.kits.length, 2);
      assert.deepEqual(
        listJson.kits.map((k: any) => k.sku).sort(),
        ['CL-KIT-001', 'CL-KIT-002']
      );
      assert.equal(listJson.kits.some((k: any) => k.sku === 'CL-PRT-001'), false);
      assert.equal(listJson.kits.every((k: any) => k.labSynced === false), true);

      // Admin POST /api/admin/catalog/sync-kits syncs both kits, skips part
      const sync1Res = await fetch(`${baseUrl}/api/admin/catalog/sync-kits`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(sync1Res.status, 200);
      const sync1 = (await sync1Res.json()) as any;
      assert.equal(sync1.ok, true);
      assert.equal(sync1.synced, 2);
      assert.equal(sync1.skipped, 1);
      assert.equal(mockDb.tables.projects.length, 2);

      // Running sync again is idempotent (still 2 projects, updated not duplicated)
      const sync2Res = await fetch(`${baseUrl}/api/admin/catalog/sync-kits`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(sync2Res.status, 200);
      const sync2 = (await sync2Res.json()) as any;
      assert.equal(sync2.synced, 2);
      assert.equal(sync2.items.every((i: any) => i.action === 'updated'), true);
      assert.equal(mockDb.tables.projects.length, 2);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('clears linkedProjectSlug/projectSlug/projectId when switching a product from kit to part', () => {
    const incoming = {
      name: 'ESP32 Board',
      slug: 'esp32-board',
      product_type: 'part',
      productType: 'part',
      linkedProjectSlug: 'old-stale-kit-slug',
      projectSlug: 'old-stale-kit-slug',
      projectId: '40000000-0000-4000-8000-000000000099',
    };
    const effective = resolveEffectiveProductType(incoming, { product_type: 'part' });
    assert.equal(effective, 'part');

    const cols = STORE_POLICIES.products.toColumns!('30000000-0000-4000-8000-000000000099', incoming);
    assert.equal(cols.product_type, 'part');
    assert.equal(cols.data.productType, 'part');
    assert.equal(cols.data.product_type, 'part');
    assert.equal(cols.data.linkedProjectSlug, null);
    assert.equal(cols.data.projectSlug, null);
    assert.equal(cols.data.projectId, null);
  });

  it('redirects UUID /product/:id to clean SEO /product/:slug (301) and keeps GET /api/mobile/catalog backward-compatible', async () => {
    const kitUuid = '30000000-0000-4000-8000-000000000003';
    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'catalog-compat-test-key';

    const { createApp } = await import('../server');
    const { createMobileRouter } = await import('../server/lib/mobileRouter');

    const sampleProducts = [
      {
        id: kitUuid,
        slug: 'esp32-wifi-2wd-robot-car-kit',
        name: 'ESP32 WiFi 2WD Robot Car Kit',
        productType: 'kit' as const,
        product_type: 'kit' as const,
        status: 'published',
        price: 1199,
        stock: 10,
        linkedProjectSlug: 'esp32-wifi-2wd-robot-car-kit',
        shortDescription: 'WiFi controlled robot car kit with Digital Lab.',
      },
      {
        id: '30000000-0000-4000-8000-000000000005',
        slug: 'l298n-motor-driver',
        name: 'L298N Motor Driver',
        productType: 'part' as const,
        product_type: 'part' as const,
        status: 'published',
        price: 549,
        stock: 10,
      },
    ];
    const sampleProjects = [
      {
        id: '40000000-0000-4000-8000-000000000003',
        slug: 'esp32-wifi-2wd-robot-car-kit',
        title: 'ESP32 WiFi 2WD Robot Car Kit',
        status: 'published',
        price: 1199,
        stock: 10,
      },
    ];

    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: sampleProducts,
        projects: sampleProjects,
      }),
    });
    app.use(
      '/api/mobile-compat-test',
      createMobileRouter(undefined, {
        catalogFetcher: async () => ({
          products: sampleProducts,
          projects: sampleProjects,
          categories: [{ id: 'cat-1', name: 'Robotics', slug: 'robotics' }],
        }),
      })
    );

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // Clean slug -> 200
      const cleanRes = await fetch(`${baseUrl}/product/esp32-wifi-2wd-robot-car-kit`, { redirect: 'manual' });
      assert.equal(cleanRes.status, 200);
      const cleanHtml = await cleanRes.text();
      assert.ok(cleanHtml.includes('ESP32 WiFi 2WD Robot Car Kit'));

      // UUID fallback -> 301 redirect to clean SEO slug
      const uuidRes = await fetch(`${baseUrl}/product/${kitUuid}`, { redirect: 'manual' });
      assert.equal(uuidRes.status, 301);
      assert.equal(uuidRes.headers.get('location'), '/product/esp32-wifi-2wd-robot-car-kit');

      // Mobile catalog backward compatibility
      const mobRes = await fetch(`${baseUrl}/api/mobile-compat-test/catalog`, {
        headers: { 'X-App-Key': 'catalog-compat-test-key' },
      });
      assert.equal(mobRes.status, 200);
      const mobJson = (await mobRes.json()) as any;
      assert.equal(mobJson.ok, true);
      assert.ok(Array.isArray(mobJson.data.products));
      assert.ok(Array.isArray(mobJson.data.projects));
      assert.ok(Array.isArray(mobJson.data.categories));
      assert.ok(Array.isArray(mobJson.data.kits));
      assert.ok(Array.isArray(mobJson.data.parts));
      assert.equal(mobJson.data.products.length, 2);
      assert.equal(mobJson.data.kits.length, 1);
      assert.equal(mobJson.data.parts.length, 1);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('CraftoLearn Admin AI Copilot (Multi-Provider Agent)', () => {
  function createInMemorySupabase() {
    const tables: Record<string, any[]> = {
      products: [
        {
          id: '30000000-0000-4000-8000-000000000001',
          slug: 'smart-auto-plant-watering-kit',
          name: 'Smart Auto Plant Watering Kit',
          sku: 'CL-KIT-001',
          product_type: 'kit',
          status: 'published',
          price: 1499,
          stock: 10,
          data: {
            id: '30000000-0000-4000-8000-000000000001',
            slug: 'smart-auto-plant-watering-kit',
            name: 'Smart Auto Plant Watering Kit',
            sku: 'CL-KIT-001',
            productType: 'kit',
            status: 'published',
            price: 1499,
            mrp: 1999,
            stock: 10,
            images: [],
            linkedProjectSlug: 'smart-auto-plant-watering-kit',
          },
        },
      ],
      projects: [],
      orders: [],
      coupons: [],
      faqs: [],
      announcements: [],
      upi_sessions: [],
      unmatched_upi_credits: [],
      users: [{ id: 'uid-admin-1', email: 'admin@craftolearn.in' }],
      user_notifications: [],
      user_device_tokens: [],
      admin_ai_sessions: [],
      admin_ai_audit_logs: [],
    };

    const makeQuery = (table: string) => {
      if (!tables[table]) tables[table] = [];
      let rows = [...tables[table]];
      const filters: Array<(r: any) => boolean> = [];
      let singleMode: 'none' | 'single' | 'maybeSingle' = 'none';
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let pendingInsert: any[] | null = null;
      let pendingUpdate: Record<string, any> | null = null;
      let pendingDelete = false;
      let pendingUpsert: any[] | null = null;

      const applyFilters = (src: any[]) =>
        src.filter((r) => filters.every((fn) => fn(r)));

      const finalize = async () => {
        if (pendingInsert) {
          const inserted = pendingInsert.map((item) => ({
            id: item.id || `gen-${Math.random().toString(36).slice(2, 10)}`,
            ...item,
          }));
          tables[table].push(...inserted);
          return {
            data: singleMode !== 'none' ? inserted[0] || null : inserted,
            error: null,
          };
        }
        if (pendingUpsert) {
          const out: any[] = [];
          for (const item of pendingUpsert) {
            const idx = tables[table].findIndex((r) => r.id && r.id === item.id);
            if (idx >= 0) {
              tables[table][idx] = { ...tables[table][idx], ...item };
              out.push(tables[table][idx]);
            } else {
              const row = { id: item.id || `gen-${Math.random().toString(36).slice(2, 10)}`, ...item };
              tables[table].push(row);
              out.push(row);
            }
          }
          return { data: singleMode !== 'none' ? out[0] || null : out, error: null };
        }
        if (pendingUpdate) {
          const matched = applyFilters(tables[table]);
          for (const r of matched) {
            Object.assign(r, pendingUpdate);
          }
          return {
            data: singleMode !== 'none' ? matched[0] || null : matched,
            error: null,
          };
        }
        if (pendingDelete) {
          const keep = tables[table].filter((r) => !filters.every((fn) => fn(r)));
          tables[table] = keep;
          return { data: null, error: null };
        }

        let resRows = applyFilters(rows);
        if (orderCol) {
          const col = orderCol;
          resRows.sort((a, b) => {
            const av = a[col] ?? '';
            const bv = b[col] ?? '';
            return orderAsc ? (av > bv ? 1 : av < bv ? -1 : 0) : av < bv ? 1 : av > bv ? -1 : 0;
          });
        }
        if (limitCount !== null) resRows = resRows.slice(0, limitCount);
        if (singleMode === 'single') {
          return resRows[0]
            ? { data: resRows[0], error: null }
            : { data: null, error: { message: 'Row not found' } };
        }
        if (singleMode === 'maybeSingle') {
          return { data: resRows[0] || null, error: null };
        }
        return { data: resRows, error: null };
      };

      const chain: any = {
        select() {
          return chain;
        },
        eq(col: string, val: any) {
          filters.push((r) => r[col] === val);
          return chain;
        },
        neq(col: string, val: any) {
          filters.push((r) => r[col] !== val);
          return chain;
        },
        in(col: string, vals: any[]) {
          filters.push((r) => vals.includes(r[col]));
          return chain;
        },
        ilike(col: string, pattern: string) {
          const needle = String(pattern).replace(/%/g, '').toLowerCase();
          filters.push((r) => String(r[col] || '').toLowerCase().includes(needle));
          return chain;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        limit(n: number) {
          limitCount = n;
          return chain;
        },
        single() {
          singleMode = 'single';
          return chain;
        },
        maybeSingle() {
          singleMode = 'maybeSingle';
          return chain;
        },
        insert(payload: any) {
          pendingInsert = Array.isArray(payload) ? payload : [payload];
          return chain;
        },
        upsert(payload: any) {
          pendingUpsert = Array.isArray(payload) ? payload : [payload];
          return chain;
        },
        update(payload: Record<string, any>) {
          pendingUpdate = payload;
          return chain;
        },
        delete() {
          pendingDelete = true;
          return chain;
        },
        then(onFulfilled: any, onRejected: any) {
          return finalize().then(onFulfilled, onRejected);
        },
      };
      return chain;
    };

    return {
      tables,
      from(table: string) {
        return makeQuery(table);
      },
    };
  }

  it('normalizes tool calling requests and responses across Gemini, OpenAI (incl. o4-mini), Anthropic, and Groq/OpenRouter', async () => {
    const {
      formatGeminiRequest,
      parseGeminiResponse,
      formatOpenAiRequest,
      parseOpenAiResponse,
      formatAnthropicRequest,
      parseAnthropicResponse,
    } = await import('../server/lib/aiProviders');

    const sampleTools = [
      {
        name: 'get_store_pulse',
        description: 'Fetch live store metrics',
        parameters: { type: 'object' as const, properties: { days: { type: 'number' } } },
      },
    ];
    const sampleMsgs = [{ role: 'user' as const, content: 'Daily ops brief' }];

    // Gemini format + parse
    const gemReq = formatGeminiRequest({
      systemPrompt: 'Sys',
      messages: sampleMsgs,
      tools: sampleTools,
      maxTokens: 1024,
      temperature: 0.2,
    });
    assert.equal(gemReq.tools[0].functionDeclarations[0].name, 'get_store_pulse');
    const gemParsed = parseGeminiResponse(
      {
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { text: 'Checking pulse...' },
                { functionCall: { name: 'get_store_pulse', args: { days: 7 } } },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8, totalTokenCount: 20 },
      },
      'gemini-2.5-flash',
      150
    );
    assert.equal(gemParsed.provider, 'gemini');
    assert.equal(gemParsed.toolCalls.length, 1);
    assert.deepEqual(gemParsed.toolCalls[0].args, { days: 7 });
    assert.equal(gemParsed.usage.totalTokens, 20);

    // OpenAI standard vs reasoning model (o4-mini)
    const oaiStd = formatOpenAiRequest({
      model: 'gpt-4o-mini',
      systemPrompt: 'Sys',
      messages: sampleMsgs,
      tools: sampleTools,
      temperature: 0.3,
    });
    assert.equal(oaiStd.temperature, 0.3);
    assert.ok(oaiStd.max_tokens);
    assert.equal(oaiStd.tools[0].function.name, 'get_store_pulse');

    const oaiReasoning = formatOpenAiRequest({
      model: 'o4-mini',
      systemPrompt: 'Sys',
      messages: sampleMsgs,
      tools: sampleTools,
      temperature: 0.3,
    });
    assert.equal(oaiReasoning.temperature, undefined);
    assert.ok(oaiReasoning.max_completion_tokens);

    const oaiParsed = parseOpenAiResponse(
      {
        choices: [
          {
            finish_reason: 'tool_calls',
            message: {
              content: null,
              tool_calls: [
                {
                  id: 'call_1',
                  function: { name: 'get_store_pulse', arguments: '{"days":30}' },
                },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      },
      'groq',
      'llama-3.3-70b-versatile',
      90
    );
    assert.equal(oaiParsed.provider, 'groq');
    assert.equal(oaiParsed.toolCalls[0].id, 'call_1');
    assert.deepEqual(oaiParsed.toolCalls[0].args, { days: 30 });

    // Anthropic format + parse
    const antReq = formatAnthropicRequest({
      model: 'claude-3-5-sonnet-20241022',
      systemPrompt: 'Sys',
      messages: sampleMsgs,
      tools: sampleTools,
    });
    assert.equal(antReq.tools[0].input_schema.type, 'object');
    const antParsed = parseAnthropicResponse(
      {
        stop_reason: 'tool_use',
        content: [
          { type: 'text', text: 'Let me check.' },
          { type: 'tool_use', id: 'toolu_99', name: 'get_store_pulse', input: { days: 14 } },
        ],
        usage: { input_tokens: 20, output_tokens: 11 },
      },
      'claude-3-5-sonnet-20241022',
      210
    );
    assert.equal(antParsed.provider, 'anthropic');
    assert.equal(antParsed.toolCalls[0].id, 'toolu_99');
    assert.deepEqual(antParsed.toolCalls[0].args, { days: 14 });
    assert.equal(antParsed.usage.totalTokens, 31);
  });

  it('fails over automatically from HTTP 429 primary provider to secondary provider with fallbackTrail', async () => {
    const { callLLMWithFailover } = await import('../server/lib/aiProviders');

    const prevGem = process.env.GEMINI_API_KEY;
    const prevOai = process.env.OPENAI_API_KEY;
    const prevAnt = process.env.ANTHROPIC_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;
    process.env.GEMINI_API_KEY = 'test-gem-key';
    process.env.OPENAI_API_KEY = 'test-oai-key';
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GROQ_API_KEY;

    try {
      const mockFetch = (async (url: string) => {
        if (String(url).includes('generativelanguage.googleapis.com')) {
          return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            choices: [{ finish_reason: 'stop', message: { content: 'Failover succeeded via OpenAI!' } }],
            usage: { prompt_tokens: 8, completion_tokens: 6, total_tokens: 14 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const result = await callLLMWithFailover({
        provider: 'auto',
        complexity: 'fast',
        systemPrompt: 'Sys',
        messages: [{ role: 'user', content: 'Hello' }],
        fetchImpl: mockFetch,
      });

      assert.equal(result.response.provider, 'openai');
      assert.equal(result.response.text, 'Failover succeeded via OpenAI!');
      assert.ok(result.fallbackTrail.length >= 2);
      assert.equal(result.fallbackTrail[0].provider, 'gemini');
      assert.equal(result.fallbackTrail[0].ok, false);
      assert.equal(result.fallbackTrail[0].status, 429);
      assert.ok(result.fallbackTrail.some((e) => e.provider === 'gemini' && e.model === 'gemini-2.5-flash-lite'));
      assert.equal(result.fallbackTrail[result.fallbackTrail.length - 1].provider, 'openai');
      assert.equal(result.fallbackTrail[result.fallbackTrail.length - 1].ok, true);
    } finally {
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      if (prevOai === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevOai;
      if (prevAnt === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = prevAnt;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
    }
  });

  it('enforces Tier-2 draft rules (spare part unlinked & draft; kit auto-syncs to projects)', async () => {
    const { executeAdminAgentTool } = await import('../server/lib/adminAgentTools');
    const mockDb = createInMemorySupabase();
    const ctx = {
      supabase: mockDb,
      adminUser: { uid: 'uid-admin-1', email: 'admin@craftolearn.in' },
      actionSecret: 'unit-test-secret-123',
      createdDrafts: [] as any[],
      pendingActions: [] as any[],
      quickLinks: [] as any[],
    };

    const partRes = await executeAdminAgentTool(
      'draft_spare_part',
      {
        name: 'ESP32 DevKit V1 30-Pin',
        price: 399,
        mrp: 549,
        category: 'Microcontrollers',
        shortDescription: '3.3V WiFi/BLE microcontroller dev board.',
        linkedProjectSlug: 'should-be-stripped',
        status: 'published',
      },
      ctx
    );
    assert.equal(partRes.ok, true);
    assert.equal(partRes.tier, 2);
    const createdPart = mockDb.tables.products.find((p) => p.product_type === 'part');
    assert.ok(createdPart);
    assert.equal(createdPart.status, 'draft');
    assert.equal(createdPart.data.linkedProjectSlug, null);
    assert.equal(createdPart.data.projectSlug, null);
    assert.equal(createdPart.data.projectId, null);

    const kitRes = await executeAdminAgentTool(
      'draft_project_kit',
      {
        name: 'Smart Ultrasonic Parking Assistant Kit',
        price: 1299,
        mrp: 1799,
        difficulty: 'Beginner',
        shortDescription: 'Arduino Uno 5V parking assistant kit with HC-SR04.',
      },
      ctx
    );
    assert.equal(kitRes.ok, true);
    assert.equal(kitRes.tier, 2);
    const createdKit = mockDb.tables.products.find(
      (p) => p.slug === 'smart-ultrasonic-parking-assistant-kit'
    );
    assert.ok(createdKit);
    assert.equal(createdKit.status, 'draft');
    assert.equal(createdKit.product_type, 'kit');
    const syncedProject = mockDb.tables.projects.find(
      (pr) => pr.slug === 'smart-ultrasonic-parking-assistant-kit'
    );
    assert.ok(syncedProject, 'Expected draft_project_kit to auto-sync into public.projects');
  });

  it('validates HMAC-SHA256 Tier-3 action tokens (valid passes; tampered, expired, wrong admin rejected with 403)', async () => {
    const {
      executeConfirmedAction,
      signAdminActionToken,
      verifyAdminActionToken,
    } = await import('../server/lib/adminAgentTools');
    const secret = 'test-hmac-secret-value';

    const { token: validToken } = signAdminActionToken(
      {
        adminUserId: 'uid-admin-1',
        actionType: 'update_product_pricing_stock',
        payload: {
          productId: '30000000-0000-4000-8000-000000000001',
          price: 1399,
          mrp: 1999,
          stock: 15,
          status: 'published',
        },
        ttlMs: 60_000,
      },
      secret
    );

    assert.equal(verifyAdminActionToken(validToken, 'uid-admin-1', secret).valid, true);
    assert.equal(verifyAdminActionToken(validToken, 'uid-other-admin', secret).valid, false);
    assert.equal(verifyAdminActionToken(`${validToken}tamper`, 'uid-admin-1', secret).valid, false);

    const { token: expiredToken } = signAdminActionToken(
      {
        adminUserId: 'uid-admin-1',
        actionType: 'sync_kits_to_labs',
        payload: {},
        ttlMs: -5_000,
      },
      secret
    );
    assert.equal(verifyAdminActionToken(expiredToken, 'uid-admin-1', secret).valid, false);

    const mockDb = createInMemorySupabase();
    const wrongAdminExec = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'uid-other-admin', email: 'other@craftolearn.in' },
      actionToken: validToken,
      actionSecret: secret,
    });
    assert.equal(wrongAdminExec.ok, false);
    assert.equal((wrongAdminExec as { ok: false; status: number }).status, 403);

    const okExec = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'uid-admin-1', email: 'admin@craftolearn.in' },
      actionToken: validToken,
      actionSecret: secret,
    });
    assert.equal(okExec.ok, true);
    assert.equal(mockDb.tables.products[0].price, 1399);
    assert.equal(mockDb.tables.products[0].stock, 15);
  });

  it('enforces 401/403 auth guards and full happy path on /api/admin/ai-agent/*', async () => {
    const { createApp } = await import('../server');
    const prevGem = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'mock-gemini-key';
    const mockDb = createInMemorySupabase();
    const actionSecret = 'route-test-secret';

    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'admin-tok') return { uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true };
        if (token === 'user-tok') return { uid: 'uid-user-1', email: 'buyer@craftolearn.in', admin: false };
        throw new Error('Invalid token');
      },
      adminAgentSupabase: mockDb,
      adminAgentActionSecret: actionSecret,
      aiFetchImpl: (async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ text: '**Ops Brief:** Store is healthy with 1 published kit.' }] },
              },
            ],
            usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 12, totalTokenCount: 27 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch,
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // Unauthenticated -> 401
      const unauthProviders = await fetch(`${baseUrl}/api/admin/ai-agent/providers`);
      assert.equal(unauthProviders.status, 401);
      const unauthChat = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hi' }),
      });
      assert.equal(unauthChat.status, 401);

      // Non-admin -> 403
      const userProviders = await fetch(`${baseUrl}/api/admin/ai-agent/providers`, {
        headers: { Authorization: 'Bearer user-tok' },
      });
      assert.equal(userProviders.status, 403);
      const userAudit = await fetch(`${baseUrl}/api/admin/ai-agent/audit`, {
        headers: { Authorization: 'Bearer user-tok' },
      });
      assert.equal(userAudit.status, 403);

      // Admin -> 200 providers, chat, sessions, audit
      const adminProviders = await fetch(`${baseUrl}/api/admin/ai-agent/providers`, {
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(adminProviders.status, 200);
      const provJson = (await adminProviders.json()) as any;
      assert.equal(provJson.ok, true);
      assert.equal(provJson.data.anyConfigured, true);

      const chatRes = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-tok',
        },
        body: JSON.stringify({ message: 'Give me ops brief', provider: 'auto', context: { activeTab: 'dashboard' } }),
      });
      assert.equal(chatRes.status, 200);
      const chatJson = (await chatRes.json()) as any;
      assert.equal(chatJson.ok, true);
      assert.equal(chatJson.data.providerUsed, 'gemini');
      assert.ok(chatJson.data.replyMarkdown.includes('Ops Brief'));

      // Bad action token -> 403
      const badConfirm = await fetch(`${baseUrl}/api/admin/ai-agent/confirm-action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-tok',
        },
        body: JSON.stringify({ actionToken: 'invalid.token' }),
      });
      assert.equal(badConfirm.status, 403);

      const sessRes = await fetch(`${baseUrl}/api/admin/ai-agent/sessions`, {
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(sessRes.status, 200);

      const auditRes = await fetch(`${baseUrl}/api/admin/ai-agent/audit`, {
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(auditRes.status, 200);
    } finally {
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('sanitizes tool schemas, preserves Gemini thoughtSignature parts, repairs tool args, and fails over from Groq 400 tool_use_failed', async () => {
    const {
      sanitizeToolParameters,
      parseToolArgumentsSafe,
      parseGeminiResponse,
      formatGeminiRequest,
      callLLMWithFailover,
    } = await import('../server/lib/aiProviders');

    const cleaned = sanitizeToolParameters(
      {
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        additionalProperties: false,
        properties: {
          mode: { type: 'string', enum: ['kit', 'part'] },
          count: { type: 'number', default: 5 },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['mode'],
      },
      { strictGemini: true }
    );
    assert.equal(cleaned.$schema, undefined);
    assert.equal(cleaned.additionalProperties, undefined);
    assert.equal(cleaned.properties.count.default, undefined);
    assert.deepEqual(cleaned.properties.mode.enum, ['kit', 'part']);

    const repaired = parseToolArgumentsSafe('```json\n{"productIdOrSlug":"CL-PRT-001","stock":15,}\n```');
    assert.equal(repaired.parseError, undefined);
    assert.deepEqual(repaired.args, { productIdOrSlug: 'CL-PRT-001', stock: 15 });

    const gemParsed = parseGeminiResponse(
      {
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { thought: true, text: 'Need to inspect live catalog first.' },
                {
                  thoughtSignature: 'sig_abc_123',
                  functionCall: { name: 'audit_catalog_health', args: {} },
                },
              ],
            },
          },
        ],
      },
      'gemini-2.5-flash',
      85
    );
    assert.equal(gemParsed.rawGeminiParts?.length, 2);
    const round2Req = formatGeminiRequest({
      systemPrompt: 'Sys',
      messages: [
        { role: 'user', content: 'Audit catalog' },
        {
          role: 'assistant',
          content: '',
          toolCalls: gemParsed.toolCalls,
          rawGeminiParts: gemParsed.rawGeminiParts,
        },
        {
          role: 'tool',
          toolName: 'audit_catalog_health',
          content: JSON.stringify({ ok: true, summary: '2 parts' }),
        },
      ],
    });
    assert.equal(round2Req.contents[1].parts[1].thoughtSignature, 'sig_abc_123');
    assert.deepEqual(round2Req.contents[2].parts[0].functionResponse.response, {
      ok: true,
      summary: '2 parts',
    });

    const round2WrappedArr = formatGeminiRequest({
      systemPrompt: 'Sys',
      messages: [
        { role: 'user', content: 'Audit catalog' },
        {
          role: 'assistant',
          content: '',
          toolCalls: gemParsed.toolCalls,
          rawGeminiParts: gemParsed.rawGeminiParts,
        },
        {
          role: 'tool',
          toolName: 'audit_catalog_health',
          content: JSON.stringify([{ id: '1' }]),
        },
      ],
    });
    assert.deepEqual(round2WrappedArr.contents[2].parts[0].functionResponse.response, {
      ok: true,
      data: [{ id: '1' }],
    });

    const prevGroq = process.env.GROQ_API_KEY;
    const prevOai = process.env.OPENAI_API_KEY;
    const prevGem = process.env.GEMINI_API_KEY;
    const prevAnt = process.env.ANTHROPIC_API_KEY;
    const prevOr = process.env.OPENROUTER_API_KEY;
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.OPENAI_API_KEY = 'test-oai-key';
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const mockFetch = (async (url: string) => {
        if (String(url).includes('api.groq.com')) {
          return new Response(
            JSON.stringify({
              error: {
                code: 'tool_use_failed',
                message: 'Failed to call a function. Please adjust your prompt.',
              },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                finish_reason: 'tool_calls',
                message: {
                  content: null,
                  tool_calls: [{ id: 'tc_1', function: { name: 'audit_catalog_health', arguments: '{}' } }],
                },
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const failover = await callLLMWithFailover({
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        systemPrompt: 'Sys',
        messages: [{ role: 'user', content: 'Audit catalog' }],
        tools: [
          {
            name: 'audit_catalog_health',
            description: 'Audit catalog',
            parameters: { type: 'object', properties: {} },
          },
        ],
        toolChoice: 'required',
        fetchImpl: mockFetch,
      });

      assert.equal(failover.response.provider, 'openai');
      assert.equal(failover.fallbackTrail[0].provider, 'groq');
      assert.equal(failover.fallbackTrail[0].status, 400);
      assert.ok(
        failover.fallbackTrail.some(
          (e) => e.provider === 'groq' && e.model === 'meta-llama/llama-4-scout-17b-16e-instruct'
        )
      );
      assert.equal(failover.fallbackTrail[failover.fallbackTrail.length - 1].provider, 'openai');
      assert.equal(failover.fallbackTrail[failover.fallbackTrail.length - 1].ok, true);
    } finally {
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
      if (prevOai === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevOai;
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      if (prevAnt === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = prevAnt;
      if (prevOr === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = prevOr;
    }
  });

  it('blocks ungrounded hallucinated answers with HTTP 422 and grounds deterministic catalog_audit playbook on live DB counts', async () => {
    const { createApp } = await import('../server');
    const prevGem = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'mock-gemini-key';

    const mockDb = createInMemorySupabase();
    mockDb.tables.products = [
      {
        id: '30000000-0000-4000-8000-000000000011',
        name: 'ESP32 DevKit V1',
        slug: 'esp32-devkit-v1',
        product_type: 'part',
        status: 'published',
        price: 500,
        stock: 10,
        data: {
          sku: 'CL-PRT-001',
          price: 500,
          stock: 10,
          product_type: 'part',
          linkedProjectSlug: 'accidental-lab-slug',
          images: [],
        },
      },
      {
        id: '30000000-0000-4000-8000-000000000012',
        name: 'HC-SR04 Ultrasonic Sensor',
        slug: 'hc-sr04-ultrasonic-sensor',
        product_type: 'part',
        status: 'published',
        price: 149,
        stock: 2,
        data: {
          sku: 'CL-PRT-002',
          price: 149,
          mrp: 199,
          stock: 2,
          product_type: 'part',
          linkedProjectSlug: null,
          images: ['https://www.craftolearn.in/sensor.webp'],
          description: 'Precision ultrasonic distance sensor module for 5V Arduino and robotics builds.',
          specs: [{ label: 'Voltage', value: '5V DC' }],
        },
      },
    ];
    mockDb.tables.projects = [];

    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'admin-tok') return { uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true };
        throw new Error('Invalid token');
      },
      adminAgentSupabase: mockDb,
      adminAgentActionSecret: 'grounding-secret',
      aiFetchImpl: (async (_url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const promptText = JSON.stringify(body);
        if (promptText.includes('VERIFIED LIVE DATABASE SNAPSHOT')) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    parts: [
                      {
                        text: '**Verified Audit:** 2 products (0 kits, 2 spare parts) and 0 projects. `CL-PRT-001` has an accidental lab link.',
                      },
                    ],
                  },
                },
              ],
              usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 15, totalTokenCount: 35 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        // Simulate an uncooperative LLM returning fabricated prose with ZERO toolCalls
        return new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: 'Your store currently has 1,218 products (872 kits + 346 parts) and 317 projects.',
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 15, totalTokenCount: 30 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Free-form data query with 0 tool calls MUST be blocked with 422 (never leak "1,218 products")
      const ungroundedRes = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({
          message: 'How many kits and orders do we have in stock right now?',
        }),
      });
      assert.equal(ungroundedRes.status, 422);
      const ungroundedJson = (await ungroundedRes.json()) as any;
      assert.equal(ungroundedJson.ok, false);
      assert.equal(ungroundedJson.code, 'UNGROUNDED_RESPONSE_BLOCKED');
      assert.equal(ungroundedJson.retryable, true);
      assert.ok(!JSON.stringify(ungroundedJson).includes('1,218'));

      // 2. Deterministic catalog_audit playbook executes audit_catalog_health BEFORE Round 1 and attaches verifiedSnapshots
      const auditRes = await fetch(`${baseUrl}/api/admin/ai-agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({
          playbookId: 'catalog_audit',
          message: 'Run a complete SEO & Catalog audit',
        }),
      });
      assert.equal(auditRes.status, 200);
      const auditJson = (await auditRes.json()) as any;
      assert.equal(auditJson.ok, true);
      assert.equal(auditJson.data.groundingStatus, 'verified_db');
      assert.equal(auditJson.data.verifiedSnapshots.catalogAudit.totalProducts, 2);
      assert.equal(auditJson.data.verifiedSnapshots.catalogAudit.totalKits, 0);
      assert.equal(auditJson.data.verifiedSnapshots.catalogAudit.totalParts, 2);
      assert.equal(auditJson.data.verifiedSnapshots.catalogAudit.totalProjects, 0);
      assert.equal(auditJson.data.traceSteps[0].toolName, 'audit_catalog_health');
      const unlinkedIssue = auditJson.data.verifiedSnapshots.catalogAudit.issues.find(
        (i: any) => i.issueCode === 'PART_LINKED_TO_LAB'
      );
      assert.ok(unlinkedIssue, 'Expected PART_LINKED_TO_LAB issue with fixPrompt');
      assert.ok(String(unlinkedIssue.fixPrompt).includes('propose_unlink_part_from_lab'));
    } finally {
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('executes V2 tools (draft_complete_kit_bundle, propose_unlink_part_from_lab, propose_update_product_details) and /test-provider', async () => {
    const { executeAdminAgentTool, executeConfirmedAction } = await import('../server/lib/adminAgentTools');
    const { createApp } = await import('../server');
    const mockDb = createInMemorySupabase();
    mockDb.tables.products.push({
      id: '30000000-0000-4000-8000-000000000099',
      name: 'NodeMCU ESP8266 Board',
      slug: '30000000-0000-4000-8000-000000000099',
      product_type: 'part',
      status: 'published',
      price: 299,
      stock: 8,
      data: {
        sku: 'CL-PRT-099',
        price: 299,
        stock: 8,
        product_type: 'part',
        linkedProjectSlug: 'bad-lab-link',
        projectSlug: 'bad-lab-link',
      },
    });

    const actionSecret = 'v2-tools-secret';
    const ctx = {
      supabase: mockDb,
      adminUser: { uid: 'uid-admin-1', email: 'admin@craftolearn.in' },
      actionSecret,
      createdDrafts: [] as any[],
      pendingActions: [] as any[],
      quickLinks: [] as any[],
    };

    // 1. draft_complete_kit_bundle creates kit draft + Digital Lab with safety notes
    const bundleRes = await executeAdminAgentTool(
      'draft_complete_kit_bundle',
      {
        name: 'Smart ESP32 Soil Monitor Kit',
        price: 1399,
        mrp: 1899,
        shortDescription: 'WiFi soil moisture alerting kit powered by 3.3V ESP32.',
        description: 'Complete hands-on IoT soil monitoring project kit with ESP32, capacitive sensor, and relay.',
        modules: [{ title: 'ESP32 Pinout & Safety', description: 'Check 3.3V logic', content: 'Wire ADC safely' }],
        wiringNotes: ['Connect sensor AOUT to GPIO34'],
      },
      ctx
    );
    assert.equal(bundleRes.ok, true);
    assert.equal(bundleRes.tier, 2);
    const createdProj = mockDb.tables.projects.find((p) => p.slug === 'smart-esp32-soil-monitor-kit');
    assert.ok(createdProj);
    assert.equal(createdProj.data.needsBenchVerification, true);
    assert.ok(
      createdProj.data.wiringNotes.some((n: string) => n.includes('3.3V') && n.includes('5V')),
      'Expected auto-injected ESP32 3.3V vs Arduino 5V safety note'
    );

    // 2. propose_unlink_part_from_lab -> confirm clears link
    const unlinkProp = await executeAdminAgentTool(
      'propose_unlink_part_from_lab',
      { productIdOrSlug: 'CL-PRT-099' },
      ctx
    );
    assert.equal(unlinkProp.ok, true);
    const unlinkToken = unlinkProp.data.proposal.actionToken;
    const unlinkExec = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'uid-admin-1', email: 'admin@craftolearn.in' },
      actionToken: unlinkToken,
      actionSecret,
    });
    assert.equal(unlinkExec.ok, true);
    const unlinkedRow = mockDb.tables.products.find((p) => p.id === '30000000-0000-4000-8000-000000000099');
    assert.equal(unlinkedRow.data.linkedProjectSlug, null);

    // 3. propose_update_product_details updates slug & MRP cleanly on confirm
    const detailProp = await executeAdminAgentTool(
      'propose_update_product_details',
      { productIdOrSlug: 'CL-PRT-099', slug: 'nodemcu-esp8266-board', mrp: 499 },
      ctx
    );
    assert.equal(detailProp.ok, true);
    const detailExec = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'uid-admin-1', email: 'admin@craftolearn.in' },
      actionToken: detailProp.data.proposal.actionToken,
      actionSecret,
    });
    assert.equal(detailExec.ok, true);
    assert.equal(unlinkedRow.slug, 'nodemcu-esp8266-board');
    assert.equal(unlinkedRow.data.mrp, 499);

    // 4. POST /api/admin/ai-agent/test-provider
    const prevGem = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'mock-gemini-key';
    const app = createApp({
      verifyToken: async () => ({ uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true }),
      adminAgentSupabase: mockDb,
      aiFetchImpl: (async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ functionCall: { name: 'health_ping', args: { status: 'ok' } } }] },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch,
    });
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const testRes = await fetch(`http://127.0.0.1:${port}/api/admin/ai-agent/test-provider`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({ provider: 'gemini' }),
      });
      assert.equal(testRes.status, 200);
      const testJson = (await testRes.json()) as any;
      assert.equal(testJson.ok, true);
      assert.equal(testJson.data.supportsTools, true);
      assert.equal(testJson.data.results[0].provider, 'gemini');
    } finally {
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('V9 Digital Lab Multi-Step Curriculum, Expiring Photo Submissions & Dual-Signature Certificates', () => {
  function createV9MockSupabase() {
    const tables: Record<string, any[]> = {
      projects: [
        {
          id: 'proj-kit-1',
          slug: 'esp32-radar-kit',
          title: 'ESP32 Ultrasonic Radar Kit',
          status: 'published',
          data: {
            id: 'proj-kit-1',
            slug: 'esp32-radar-kit',
            title: 'ESP32 Ultrasonic Radar Kit',
            category: 'Robotics',
            difficulty: 'Beginner',
            curriculumSteps: [
              {
                id: 's1',
                order: 1,
                stepType: 'intro',
                title: 'Intro & BOM',
                estimatedMinutes: 10,
                contentMarkdown: 'Unpack kit.',
                bomItems: [{ partName: 'ESP32 DevKit', qty: 1 }],
              },
              {
                id: 's2',
                order: 2,
                stepType: 'submission',
                title: 'Upload Build Photo',
                estimatedMinutes: 5,
                contentMarkdown: 'Upload a clear photo.',
                submissionPrompt: 'Take a photo of your radar build.',
              },
            ],
          },
        },
      ],
      products: [
        {
          id: 'prod-part-1',
          slug: 'hc-sr04-spare-part',
          name: 'HC-SR04 Ultrasonic Sensor',
          product_type: 'part',
          status: 'published',
          data: { productType: 'part', sku: 'CL-PRT-001' },
        },
      ],
      orders: [
        {
          id: 'ord-kit-owner',
          user_id: 'uid-kit-buyer',
          payment_status: 'verified',
          order_status: 'confirmed',
          data: {
            paymentStatus: 'verified',
            orderStatus: 'confirmed',
            items: [
              {
                productId: 'prod-kit-1',
                productSlug: 'esp32-radar-kit',
                linkedProjectSlug: 'esp32-radar-kit',
                productType: 'kit',
                title: 'ESP32 Ultrasonic Radar Kit',
              },
            ],
          },
        },
        {
          id: 'ord-part-only',
          user_id: 'uid-part-buyer',
          payment_status: 'verified',
          order_status: 'confirmed',
          data: {
            paymentStatus: 'verified',
            orderStatus: 'confirmed',
            items: [
              {
                productId: 'prod-part-1',
                productSlug: 'hc-sr04-spare-part',
                productType: 'part',
                title: 'HC-SR04 Ultrasonic Sensor',
                linkedProjectSlug: 'esp32-radar-kit',
              },
            ],
          },
        },
      ],
      user_entitlements: [],
      submissions: [],
      certificates: [],
      site_content: [
        {
          id: 'certificate_config',
          data: {
            issuerName: 'CraftoLearn by Origlena',
            issuerTagline: 'Hands-On STEM & DIY Electronics Lab',
            certificatePrefix: 'CL-CERT',
            signatory1: {
              id: 'signatory_1',
              name: 'Jarjish Alam',
              title: 'Founder',
              designation: 'Founder',
              organization: 'CraftoLearn by Origlena',
              signatureUrl: 'https://www.craftolearn.in/sig1.png',
              enabled: true,
            },
            signatory2: {
              id: 'signatory_2',
              name: 'Co-Evaluator Test',
              title: 'Mentor',
              designation: 'Mentor',
              organization: 'CraftoLearn by Origlena',
              signatureUrl: 'https://www.craftolearn.in/sig2.png',
              enabled: true,
            },
          },
        },
      ],
      user_notifications: [],
      users: [
        { id: 'uid-kit-buyer', email: 'student@craftolearn.in', data: { name: 'Aarav Sen', email: 'student@craftolearn.in' } },
        { id: 'uid-part-buyer', email: 'partbuyer@craftolearn.in', data: { name: 'Part Buyer', email: 'partbuyer@craftolearn.in' } },
        { id: 'uid-unpurchased', email: 'other@craftolearn.in', data: { name: 'Other User', email: 'other@craftolearn.in' } },
        { id: 'uid-admin-1', email: 'admin@craftolearn.in', data: { name: 'Admin', role: 'admin' } },
      ],
    };

    const storageFiles = new Map<string, { bucket: string; contentType: string; bytes: number }>();

    const makeQuery = (table: string) => {
      if (!tables[table]) tables[table] = [];
      let filters: Array<(r: any) => boolean> = [];
      let singleMode: 'none' | 'single' | 'maybeSingle' = 'none';
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let pendingInsert: any[] | null = null;
      let pendingUpdate: Record<string, any> | null = null;
      let pendingUpsert: any[] | null = null;
      let pendingDelete = false;

      const exec = async () => {
        if (pendingInsert) {
          const inserted = pendingInsert.map((item) => ({
            id: item.id || `sub-${Math.random().toString(36).slice(2, 10)}`,
            created_at: item.created_at || new Date().toISOString(),
            updated_at: item.updated_at || new Date().toISOString(),
            ...item,
          }));
          tables[table].push(...inserted);
          return { data: singleMode !== 'none' ? inserted[0] : inserted, error: null };
        }
        if (pendingUpsert) {
          const out: any[] = [];
          for (const item of pendingUpsert) {
            const idx = tables[table].findIndex((r) => r.id && r.id === item.id);
            if (idx >= 0) {
              tables[table][idx] = { ...tables[table][idx], ...item };
              out.push(tables[table][idx]);
            } else {
              const row = { id: item.id || `row-${Math.random().toString(36).slice(2, 10)}`, ...item };
              tables[table].push(row);
              out.push(row);
            }
          }
          return { data: singleMode !== 'none' ? out[0] : out, error: null };
        }
        if (pendingUpdate) {
          const matched = tables[table].filter((r) => filters.every((fn) => fn(r)));
          for (const r of matched) Object.assign(r, pendingUpdate);
          return { data: singleMode !== 'none' ? matched[0] || null : matched, error: null };
        }
        if (pendingDelete) {
          tables[table] = tables[table].filter((r) => !filters.every((fn) => fn(r)));
          return { data: null, error: null };
        }

        let resRows = tables[table].filter((r) => filters.every((fn) => fn(r)));
        if (orderCol) {
          const col = orderCol;
          resRows.sort((a, b) => {
            const av = a[col] ?? '';
            const bv = b[col] ?? '';
            return orderAsc ? (av > bv ? 1 : av < bv ? -1 : 0) : av < bv ? 1 : av > bv ? -1 : 0;
          });
        }
        if (limitCount !== null) resRows = resRows.slice(0, limitCount);
        if (singleMode === 'single') {
          return resRows[0] ? { data: resRows[0], error: null } : { data: null, error: { message: 'Not found' } };
        }
        if (singleMode === 'maybeSingle') {
          return { data: resRows[0] || null, error: null };
        }
        return { data: resRows, error: null };
      };

      const chain: any = {
        select: () => chain,
        insert: (vals: any) => {
          pendingInsert = Array.isArray(vals) ? vals : [vals];
          return chain;
        },
        upsert: (vals: any) => {
          pendingUpsert = Array.isArray(vals) ? vals : [vals];
          return chain;
        },
        update: (vals: Record<string, any>) => {
          pendingUpdate = vals;
          return chain;
        },
        delete: () => {
          pendingDelete = true;
          return chain;
        },
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return chain;
        },
        neq: (col: string, val: any) => {
          filters.push((r) => r[col] !== val);
          return chain;
        },
        in: (col: string, vals: any[]) => {
          filters.push((r) => vals.includes(r[col]));
          return chain;
        },
        not: (col: string, op: string, val: any) => {
          if (op === 'is' && val === null) filters.push((r) => r[col] !== null && r[col] !== undefined);
          return chain;
        },
        is: (col: string, val: any) => {
          filters.push((r) => (val === null ? r[col] === null || r[col] === undefined : r[col] === val));
          return chain;
        },
        lt: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] < val);
          return chain;
        },
        lte: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] <= val);
          return chain;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        maybeSingle: () => {
          singleMode = 'maybeSingle';
          return exec();
        },
        single: () => {
          singleMode = 'single';
          return exec();
        },
        then: (resolve: any, reject: any) => exec().then(resolve, reject),
      };
      return chain;
    };

    const storage = {
      from: (bucket: string) => ({
        upload: async (path: string, buffer: Buffer, opts?: { contentType?: string }) => {
          storageFiles.set(path, { bucket, contentType: opts?.contentType || 'application/octet-stream', bytes: buffer.length });
          return { data: { path }, error: null };
        },
        createSignedUrl: async (path: string, expiresIn: number) => ({
          data: storageFiles.has(path)
            ? { signedUrl: `https://signed.craftolearn.test/${bucket}/${path}?exp=${expiresIn}` }
            : null,
          error: storageFiles.has(path) ? null : { message: 'Missing file' },
        }),
        remove: async (paths: string[]) => {
          for (const p of paths) storageFiles.delete(p);
          return { data: paths.map((p) => ({ name: p })), error: null };
        },
      }),
    };

    return {
      tables,
      storageFiles,
      from: (table: string) => makeQuery(table),
      storage,
    };
  }

  it('resolves V9 curriculumSteps directly and falls back cleanly from legacy modules[]', async () => {
    const { resolveProjectCurriculumSteps } = await import('../server/lib/curriculum');

    const v9Steps = resolveProjectCurriculumSteps({
      title: 'Radar Kit',
      curriculumSteps: [
        {
          id: 'step-a',
          order: 1,
          stepType: 'pin_config',
          title: 'Wiring',
          estimatedMinutes: 15,
          contentMarkdown: 'Connect TRIG to D9.',
          pinConfigs: [{ fromComponent: 'HC-SR04', fromPin: 'TRIG', toBoard: 'Arduino', toPin: 'D9' }],
        },
      ],
    });
    assert.equal(v9Steps.length, 1);
    assert.equal(v9Steps[0].stepType, 'pin_config');

    const legacySteps = resolveProjectCurriculumSteps({
      title: 'Legacy Kit',
      modules: [
        { title: 'Overview', type: 'intro', content: 'Intro text', published: true },
        { title: 'Firmware', type: 'programming', code: 'void setup() {}', codeLanguage: 'arduino', published: true },
      ],
    });
    assert.ok(legacySteps.length >= 2);
    assert.equal(legacySteps[0].stepType, 'intro');
    assert.equal(legacySteps[1].stepType, 'code');
  });

  it('accepts signatures upload folder in sanitizeUploadFolder', () => {
    assert.equal(sanitizeUploadFolder('signatures'), 'signatures');
  });

  it('enforces kit-only entitlement, 1.5MB/MIME/note validation, 5-day auto-purge, cron auth, approve/reject, and zero-PII dual-sig verification', async () => {
    const { createApp } = await import('../server');
    const { cleanupExpiredSubmissionPhotos } = await import('../server/lib/submissions');

    const prevAppKey = process.env.MOBILE_APP_API_KEY;
    const prevCronSecret = process.env.CRON_SECRET;
    process.env.MOBILE_APP_API_KEY = 'v9-mobile-key';
    delete process.env.CRON_SECRET;

    const mockDb = createV9MockSupabase();
    const adminAlerts: any[] = [];
    const studentAlerts: any[] = [];

    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'kit-tok') return { uid: 'uid-kit-buyer', email: 'student@craftolearn.in', admin: false } as any;
        if (token === 'part-tok') return { uid: 'uid-part-buyer', email: 'partbuyer@craftolearn.in', admin: false } as any;
        if (token === 'other-tok') return { uid: 'uid-unpurchased', email: 'other@craftolearn.in', admin: false } as any;
        if (token === 'admin-tok') return { uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true } as any;
        throw new Error('Invalid token');
      },
      submissionsSupabase: mockDb,
      notifyAdminsFn: async (payload: any) => {
        adminAlerts.push(payload);
      },
      notifyStudentFn: async (userId: string, payload: any) => {
        studentAlerts.push({ userId, ...payload });
      },
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    const tinyWebp = `data:image/webp;base64,${Buffer.from('RIFF....WEBPfakebytes').toString('base64')}`;

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Unpurchased & spare-part-only buyers MUST get 403 on both web & mobile submit
      for (const tok of ['other-tok', 'part-tok']) {
        const webDeny = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'Test' }),
        });
        assert.equal(webDeny.status, 403);

        const mobDeny = await fetch(`${baseUrl}/api/mobile/learn/esp32-radar-kit/submit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-App-Key': 'v9-mobile-key',
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'Test' }),
        });
        assert.equal(mobDeny.status, 403);
      }

      // 2. Reject bad MIME, > 1.5MB, and buildNote > 300 chars
      const badMime = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer kit-tok' },
        body: JSON.stringify({ fileBase64: 'data:text/plain;base64,aGVsbG8=', contentType: 'text/plain' }),
      });
      assert.equal(badMime.status, 400);

      const bigBuf = Buffer.alloc(1.6 * 1024 * 1024, 1).toString('base64');
      const tooBig = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer kit-tok' },
        body: JSON.stringify({ fileBase64: bigBuf, contentType: 'image/webp' }),
      });
      assert.equal(tooBig.status, 413);

      const longNote = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer kit-tok' },
        body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'x'.repeat(301) }),
      });
      assert.equal(longNote.status, 400);

      // 3. Valid kit owner upload succeeds, sets 5-day expiry, notifies admins
      const okSubmit = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer kit-tok' },
        body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'Radar sweeps cleanly.' }),
      });
      assert.equal(okSubmit.status, 201);
      const okJson = (await okSubmit.json()) as any;
      assert.equal(okJson.ok, true);
      assert.equal(okJson.data.status, 'pending');
      assert.ok(okJson.data.photoExpiresAt);
      const firstSubId = okJson.data.id;
      const firstPhotoPath = mockDb.tables.submissions[0].photo_path;
      assert.match(firstPhotoPath, /^uid-kit-buyer\/submissions\/esp32-radar-kit-\d+\.webp$/);
      assert.equal(mockDb.storageFiles.has(firstPhotoPath), true);
      assert.equal(adminAlerts.length, 1);

      // 4. Reject requires note
      const badReject = await fetch(`${baseUrl}/api/admin/submissions/${firstSubId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({ action: 'reject', note: '' }),
      });
      assert.equal(badReject.status, 400);

      // 5. Reject with note sets rejected & notifies student
      const okReject = await fetch(`${baseUrl}/api/admin/submissions/${firstSubId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({ action: 'reject', note: 'Please show the ESP32 wiring clearly.' }),
      });
      assert.equal(okReject.status, 200);
      assert.equal(mockDb.tables.submissions[0].status, 'rejected');
      assert.equal(studentAlerts.length, 1);

      // 6. Re-upload deletes previous photo & stores new photo
      const resubmit = await fetch(`${baseUrl}/api/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer kit-tok' },
        body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'Clearer wiring shot.' }),
      });
      assert.equal(resubmit.status, 201);
      const newPhotoPath = mockDb.tables.submissions[0].photo_path;
      assert.equal(mockDb.storageFiles.has(firstPhotoPath), false);
      assert.equal(mockDb.storageFiles.has(newPhotoPath), true);

      // 7. Cron endpoint fails closed (503 unset, 401 wrong token, 200 valid token)
      const cronUnset = await fetch(`${baseUrl}/api/cron/cleanup-submissions`);
      assert.equal(cronUnset.status, 503);

      process.env.CRON_SECRET = 'super-cron-secret';
      const cronWrong = await fetch(`${baseUrl}/api/cron/cleanup-submissions`, {
        headers: { Authorization: 'Bearer wrong-token' },
      });
      assert.equal(cronWrong.status, 401);

      // Expire the photo manually by backdating photo_expires_at
      mockDb.tables.submissions[0].photo_expires_at = new Date(Date.now() - 60_000).toISOString();
      mockDb.tables.submissions[0].data.photoExpiresAt = mockDb.tables.submissions[0].photo_expires_at;

      const cronOk = await fetch(`${baseUrl}/api/cron/cleanup-submissions`, {
        headers: { Authorization: 'Bearer super-cron-secret' },
      });
      assert.equal(cronOk.status, 200);
      assert.equal(mockDb.storageFiles.has(newPhotoPath), false);
      assert.equal(mockDb.tables.submissions[0].photo_path, null);
      assert.ok(mockDb.tables.submissions[0].photo_purged_at);
      assert.equal(mockDb.tables.submissions[0].status, 'expired');
      assert.ok(mockDb.tables.submissions[0].review_note.includes('5 days'));

      // 8. Fresh upload -> Approve issues CL-CERT-* dual-signature cert & public verify leaks zero PII
      const freshSub = await fetch(`${baseUrl}/api/mobile/learn/esp32-radar-kit/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'v9-mobile-key',
          Authorization: 'Bearer kit-tok',
        },
        body: JSON.stringify({ fileBase64: tinyWebp, contentType: 'image/webp', buildNote: 'Final working radar!' }),
      });
      assert.equal(freshSub.status, 201);

      const approveRes = await fetch(`${baseUrl}/api/admin/submissions/${firstSubId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-tok' },
        body: JSON.stringify({ action: 'approve', note: 'Great build!' }),
      });
      assert.equal(approveRes.status, 200);
      const approveJson = (await approveRes.json()) as any;
      const certId = approveJson.data.certificate.certificateId;
      assert.match(certId, /^CL-CERT-\d{4}-[A-Z0-9]{6}$/);
      assert.equal(approveJson.data.certificate.signatoriesSnapshot.length, 2);

      // Running cleanup after approval must NOT revoke/touch certificate or status
      const approvedPhotoPath = mockDb.tables.submissions[0].photo_path;
      mockDb.tables.submissions[0].photo_expires_at = new Date(Date.now() - 60_000).toISOString();
      mockDb.tables.submissions[0].data.photoExpiresAt = mockDb.tables.submissions[0].photo_expires_at;
      await cleanupExpiredSubmissionPhotos(mockDb);
      assert.equal(mockDb.storageFiles.has(approvedPhotoPath), false);
      assert.equal(mockDb.tables.submissions[0].status, 'approved');
      assert.equal(mockDb.tables.certificates.length, 1);

      // Public verify returns dual signatories and zero private email/phone
      const verifyRes = await fetch(`${baseUrl}/api/certificates/verify/${certId}`);
      assert.equal(verifyRes.status, 200);
      const verifyJson = (await verifyRes.json()) as any;
      const serialized = JSON.stringify(verifyJson);
      assert.equal(verifyJson.certificate.signatoriesSnapshot.length, 2);
      assert.equal(verifyJson.certificate.issuerName, 'CraftoLearn by Origlena');
      assert.equal(serialized.includes('student@craftolearn.in'), false);
    } finally {
      if (prevAppKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevAppKey;
      if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevCronSecret;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Admin AI Agent V3 — Live Supabase Read, V9 5-Step Labs & End-to-End Ops', () => {
  function createV3MockSupabase(seed?: Record<string, any[]>) {
    const tables: Record<string, any[]> = {
      products: [],
      projects: [],
      categories: [],
      submissions: [],
      certificates: [],
      users: [],
      user_entitlements: [],
      user_notifications: [],
      user_device_tokens: [],
      site_content: [],
      announcements: [],
      faqs: [],
      product_reviews: [],
      feedback: [],
      orders: [],
      coupons: [],
      webhook_events: [],
      ...(seed || {}),
    };

    const makeQuery = (table: string) => {
      let mode: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
      let countOnly = false;
      let wantCount = false;
      let singleMode: 'none' | 'maybeSingle' | 'single' = 'none';
      let updatePayload: any = null;
      let insertRows: any[] = [];
      let orderCol = '';
      let orderAsc = true;
      let limitCount: number | null = null;
      let rangeSlice: [number, number] | null = null;
      const filters: Array<(r: any) => boolean> = [];

      const run = async () => {
        if (!tables[table]) tables[table] = [];
        const rows = tables[table];

        if (mode === 'insert') {
          const inserted = insertRows.map((r) => ({ ...r }));
          rows.push(...inserted);
          return {
            data: singleMode === 'none' ? inserted : inserted[0] || null,
            error: null,
          };
        }

        if (mode === 'upsert') {
          const out: any[] = [];
          for (const raw of insertRows) {
            const idx = rows.findIndex((r) => r.id === raw.id || (raw.slug && r.slug === raw.slug));
            if (idx >= 0) {
              rows[idx] = { ...rows[idx], ...raw };
              out.push(rows[idx]);
            } else {
              rows.push({ ...raw });
              out.push(raw);
            }
          }
          return {
            data: singleMode === 'none' ? out : out[0] || null,
            error: null,
          };
        }

        let matched = rows.filter((r) => filters.every((fn) => fn(r)));

        if (mode === 'update') {
          for (const row of matched) {
            Object.assign(row, updatePayload);
          }
          return {
            data: singleMode === 'none' ? matched : matched[0] || null,
            error: null,
          };
        }

        if (mode === 'delete') {
          const removed = [...matched];
          tables[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
          return { data: removed, error: null };
        }

        if (orderCol) {
          matched = [...matched].sort((a, b) => {
            const av = a[orderCol] ?? '';
            const bv = b[orderCol] ?? '';
            return av === bv ? 0 : (av > bv ? 1 : -1) * (orderAsc ? 1 : -1);
          });
        }

        const total = matched.length;
        if (countOnly) {
          return { data: null, count: total, error: null };
        }
        if (rangeSlice) {
          matched = matched.slice(rangeSlice[0], rangeSlice[1] + 1);
        } else if (limitCount !== null) {
          matched = matched.slice(0, limitCount);
        }

        if (singleMode === 'maybeSingle') {
          return { data: matched[0] || null, count: wantCount ? total : undefined, error: null };
        }
        if (singleMode === 'single') {
          return matched[0]
            ? { data: matched[0], count: wantCount ? total : undefined, error: null }
            : { data: null, error: { message: 'Row not found' } };
        }
        return { data: matched, count: wantCount ? total : undefined, error: null };
      };

      const chain: any = {
        select: (_expr?: string, opts?: { count?: string; head?: boolean }) => {
          wantCount = opts?.count === 'exact';
          countOnly = Boolean(opts?.head);
          return chain;
        },
        insert: (val: any) => {
          mode = 'insert';
          insertRows = Array.isArray(val) ? val : [val];
          return chain;
        },
        upsert: (val: any) => {
          mode = 'upsert';
          insertRows = Array.isArray(val) ? val : [val];
          return chain;
        },
        update: (val: any) => {
          mode = 'update';
          updatePayload = val;
          return chain;
        },
        delete: () => {
          mode = 'delete';
          return chain;
        },
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return chain;
        },
        neq: (col: string, val: any) => {
          filters.push((r) => r[col] !== val);
          return chain;
        },
        gt: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] > val);
          return chain;
        },
        gte: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] >= val);
          return chain;
        },
        lt: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] < val);
          return chain;
        },
        lte: (col: string, val: any) => {
          filters.push((r) => r[col] != null && r[col] <= val);
          return chain;
        },
        ilike: (col: string, pattern: string) => {
          const needle = String(pattern || '').replace(/%/g, '').toLowerCase();
          filters.push((r) => String(r[col] ?? '').toLowerCase().includes(needle));
          return chain;
        },
        is: (col: string, val: any) => {
          filters.push((r) => (val === null ? r[col] == null : r[col] === val));
          return chain;
        },
        in: (col: string, vals: any[]) => {
          filters.push((r) => vals.includes(r[col]));
          return chain;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        range: (from: number, to: number) => {
          rangeSlice = [from, to];
          return chain;
        },
        maybeSingle: () => {
          singleMode = 'maybeSingle';
          return run();
        },
        single: () => {
          singleMode = 'single';
          return run();
        },
        then: (resolve: any, reject: any) => run().then(resolve, reject),
      };
      return chain;
    };

    const rpc = async (fnName: string) => {
      if (fnName === 'admin_inspect_public_schema') {
        return {
          data: [
            {
              table_name: 'products',
              row_count: tables.products.length,
              columns: [
                { name: 'id', type: 'text', nullable: false },
                { name: 'slug', type: 'text', nullable: false },
                { name: 'product_type', type: 'text', nullable: true },
              ],
            },
            {
              table_name: 'user_device_tokens',
              row_count: tables.user_device_tokens.length,
              columns: [
                { name: 'id', type: 'text', nullable: false },
                { name: 'fcm_token', type: 'text', nullable: false },
              ],
            },
            {
              table_name: 'site_content',
              row_count: tables.site_content.length,
              columns: [
                { name: 'id', type: 'text', nullable: false },
                { name: 'data', type: 'jsonb', nullable: true },
              ],
            },
          ],
          error: null,
        };
      }
      return { data: null, error: { message: `Unknown RPC ${fnName}` } };
    };

    return {
      tables,
      from: (table: string) => makeQuery(table),
      rpc,
      storage: {
        from: () => ({
          createSignedUrl: async () => ({ data: { signedUrl: 'https://signed.example/photo.webp' }, error: null }),
          remove: async () => ({ data: [], error: null }),
        }),
      },
    };
  }

  function makeV3ToolCtx(supabase: any, adminUid = 'admin-v3-1') {
    return {
      supabase,
      adminUser: { uid: adminUid, email: 'admin@craftolearn.in' },
      actionSecret: 'v3-test-hmac-secret-key-at-least-32-chars',
      createdDrafts: [] as any[],
      pendingActions: [] as any[],
      quickLinks: [] as any[],
      tablePreviews: [] as any[],
    };
  }

  it('inspects live public schema via RPC, blocks restricted tables, caps limit <= 50, and redacts sensitive fields', async () => {
    const { executeAdminAgentTool } = await import('../server/lib/adminAgentTools');

    const deviceRows = Array.from({ length: 65 }, (_, i) => ({
      id: `tok-${i + 1}`,
      user_id: `u-${i + 1}`,
      fcm_token: `secret-fcm-device-token-${i + 1}`,
      webhook_secret: `whsec_super_secret_${i + 1}`,
      data: {
        password: `raw-password-${i + 1}`,
        apiKey: `sk-live-secret-${i + 1}`,
        platform: 'android',
      },
    }));

    const mockDb = createV3MockSupabase({
      user_device_tokens: deviceRows,
    });
    const ctx = makeV3ToolCtx(mockDb);

    // 1. Live schema inspection via RPC
    const schemaRes = await executeAdminAgentTool('inspect_database_schema', {}, ctx);
    assert.equal(schemaRes.ok, true);
    assert.equal(schemaRes.data.source, 'rpc_schema');
    assert.equal(schemaRes.data.tableCount, 3);
    assert.equal(ctx.tablePreviews.length, 1);
    assert.equal(ctx.tablePreviews[0].source, 'rpc_schema');

    // 2. Blocks auth.users, storage.objects, and unknown tables
    const authRes = await executeAdminAgentTool('query_supabase_table', { table: 'auth.users' }, ctx);
    assert.equal(authRes.ok, false);
    const storageRes = await executeAdminAgentTool('query_supabase_table', { table: 'storage.objects' }, ctx);
    assert.equal(storageRes.ok, false);
    const unknownRes = await executeAdminAgentTool('query_supabase_table', { table: 'totally_unknown_table' }, ctx);
    assert.equal(unknownRes.ok, false);

    // 3. Caps limit <= 50 even when caller asks for 999 & recursively redacts secrets
    const qRes = await executeAdminAgentTool(
      'query_supabase_table',
      { table: 'user_device_tokens', limit: 999 },
      ctx
    );
    assert.equal(qRes.ok, true);
    assert.equal(qRes.data.returnedCount, 50);
    assert.equal(qRes.data.totalCount, 65);
    const serialized = JSON.stringify(qRes.data.rows);
    assert.equal(serialized.includes('secret-fcm-device-token'), false);
    assert.equal(serialized.includes('whsec_super_secret'), false);
    assert.equal(serialized.includes('raw-password'), false);
    assert.equal(serialized.includes('sk-live-secret'), false);
    assert.ok(serialized.includes('[REDACTED]'));
    assert.ok(qRes.data.redactedFields.length >= 3);
  });

  it('drafts a complete Kit + V9 5-step Digital Lab as draft, links live spare part BOM, and flags bench verification', async () => {
    const { executeAdminAgentTool } = await import('../server/lib/adminAgentTools');

    const mockDb = createV3MockSupabase({
      categories: [
        { id: 'cat-robotics', name: 'Robotics Kits', slug: 'robotics-kits', sort_order: 1, data: { name: 'Robotics Kits', slug: 'robotics-kits', type: 'kit' } },
      ],
      products: [
        {
          id: 'part-hcsr04',
          name: 'HC-SR04 Ultrasonic Sensor',
          slug: 'hc-sr04-sensor',
          product_type: 'part',
          status: 'published',
          price: 99,
          stock: 25,
          data: { id: 'part-hcsr04', name: 'HC-SR04 Ultrasonic Sensor', slug: 'hc-sr04-sensor', product_type: 'part', status: 'published', price: 99, stock: 25 },
        },
      ],
    });
    const ctx = makeV3ToolCtx(mockDb);

    const res = await executeAdminAgentTool(
      'draft_complete_kit_bundle',
      {
        name: 'Smart Distance Radar Kit',
        categoryName: 'Robotics Kits',
        price: 1299,
        mrp: 1699,
        stock: 10,
        description: 'Complete Arduino ultrasonic radar kit with V9 Digital Lab.',
        inTheBox: ['HC-SR04 Ultrasonic Sensor', 'Arduino Uno R3'],
        pinConfigs: [{ fromComponent: 'HC-SR04', fromPin: 'TRIG', toBoard: 'Arduino Uno', toPin: 'D9' }],
        starterCode: 'void setup() { Serial.begin(9600); }\nvoid loop() {}',
      },
      ctx
    );

    assert.equal(res.ok, true);
    assert.equal(mockDb.tables.products.length, 2);
    const createdKit = mockDb.tables.products.find((p) => p.slug === 'smart-distance-radar-kit');
    assert.ok(createdKit);
    assert.equal(createdKit.product_type, 'kit');
    assert.equal(createdKit.status, 'draft');

    assert.equal(mockDb.tables.projects.length, 1);
    const createdProj = mockDb.tables.projects[0];
    assert.equal(createdProj.data.status, 'draft');
    assert.equal(createdProj.data.needsBenchVerification, true);

    const stepTypes = (createdProj.data.curriculumSteps || []).map((st: any) => st.stepType);
    assert.deepEqual(stepTypes, ['intro', 'pin_config', 'code', 'testing_viva', 'submission']);

    const introStep = createdProj.data.curriculumSteps.find((st: any) => st.stepType === 'intro');
    assert.equal(introStep.bomItems[0].linkedPartSlug, 'hc-sr04-sensor');

    const vivaStep = createdProj.data.curriculumSteps.find((st: any) => st.stepType === 'testing_viva');
    assert.equal(Array.isArray(vivaStep.vivaQuestions), true);
    assert.ok(vivaStep.vivaQuestions.length >= 5);
  });

  it('gates submission review behind HMAC confirm, rejects wrong admin UID (403), and issues CL-CERT-* with Jarjish Alam default signatory on confirm', async () => {
    const { executeAdminAgentTool, executeConfirmedAction } = await import('../server/lib/adminAgentTools');

    const mockDb = createV3MockSupabase({
      submissions: [
        {
          id: 'sub-v3-1',
          user_id: 'student-v3-1',
          project_id: 'proj-radar-1',
          project_slug: 'smart-radar-kit',
          status: 'pending',
          photo_path: 'submissions/student-v3-1/radar.webp',
          photo_expires_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          data: {
            id: 'sub-v3-1',
            userId: 'student-v3-1',
            studentName: 'Aarav Sharma',
            studentEmail: 'aarav@example.com',
            projectId: 'proj-radar-1',
            projectSlug: 'smart-radar-kit',
            projectTitle: 'Smart Radar Kit',
            status: 'pending',
          },
        },
      ],
    });
    const ctx = makeV3ToolCtx(mockDb, 'admin-v3-owner');

    // 1. Proposal creates signed token without mutating submission or certificates
    const propRes = await executeAdminAgentTool(
      'propose_review_submission',
      { submissionId: 'sub-v3-1', action: 'approve', note: 'Clean wiring and working radar!' },
      ctx
    );
    assert.equal(propRes.ok, true);
    assert.equal(ctx.pendingActions.length, 1);
    assert.equal(mockDb.tables.submissions[0].status, 'pending');
    assert.equal(mockDb.tables.certificates.length, 0);

    const token = ctx.pendingActions[0].actionToken;

    // 2. Wrong admin UID rejected with 403
    const wrongAdmin = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'other-admin-uid', email: 'other@craftolearn.in' },
      actionToken: token,
      actionSecret: ctx.actionSecret,
    });
    assert.equal(wrongAdmin.ok, false);
    if (wrongAdmin.ok === false) {
      assert.equal(wrongAdmin.status, 403);
    }
    assert.equal(mockDb.tables.submissions[0].status, 'pending');

    // 3. Valid admin confirm approves submission & issues CL-CERT-* cert with real default signatory only
    const okConfirm = await executeConfirmedAction({
      supabase: mockDb,
      adminUser: { uid: 'admin-v3-owner', email: 'admin@craftolearn.in' },
      actionToken: token,
      actionSecret: ctx.actionSecret,
    });
    assert.equal(okConfirm.ok, true);
    assert.equal(mockDb.tables.submissions[0].status, 'approved');
    assert.equal(mockDb.tables.certificates.length, 1);
    assert.match(mockDb.tables.certificates[0].id, /^CL-CERT-\d{4}-[A-Z0-9]{6}$/);
    assert.equal(mockDb.tables.certificates[0].data.signatoriesSnapshot.length, 1);
    assert.equal(mockDb.tables.certificates[0].data.signatoriesSnapshot[0].name, 'Jarjish Alam');
  });

  it('blocks Spare Part lab entitlement grants, blocks secret keys in site_content, and detects V3 intents/playbooks', async () => {
    const { executeAdminAgentTool } = await import('../server/lib/adminAgentTools');
    const { detectDataOrActionIntent, detectPlaybookFromMessage } = await import('../server/lib/adminAgent');

    const mockDb = createV3MockSupabase({
      products: [
        {
          id: 'part-servo-1',
          name: 'SG90 Micro Servo',
          slug: 'sg90-micro-servo',
          product_type: 'part',
          status: 'published',
          data: { id: 'part-servo-1', name: 'SG90 Micro Servo', slug: 'sg90-micro-servo', product_type: 'part' },
        },
      ],
      users: [
        { id: 'u-student-1', email: 'maker@craftolearn.in', data: { email: 'maker@craftolearn.in' } },
      ],
      site_content: [
        { id: 'hero-main', data: { headline: 'Build real hardware.' } },
      ],
    });
    const ctx = makeV3ToolCtx(mockDb);

    // 1. Spare Part entitlement grant strictly blocked
    const partGrant = await executeAdminAgentTool(
      'propose_grant_lab_entitlement',
      { userEmailOrId: 'maker@craftolearn.in', projectSlug: 'sg90-micro-servo', reason: 'Test grant' },
      ctx
    );
    assert.equal(partGrant.ok, false);
    assert.ok(partGrant.summary.includes('Spare Part'));

    // 2. Secret key patch inside site_content blocked
    const secretPatch = await executeAdminAgentTool(
      'propose_update_storefront_content',
      {
        entityType: 'site_content',
        id: 'hero-main',
        patch: { webhook_secret: 'tampered', api_key: 'bad' },
      },
      ctx
    );
    assert.equal(secretPatch.ok, false);
    assert.ok(secretPatch.summary.includes('Blocked'));

    // 3. V3 intent detection & playbook routing
    assert.equal(detectDataOrActionIntent('Inspect supabase public schema tables'), true);
    assert.equal(detectDataOrActionIntent('Review pending build submissions and certificates'), true);
    assert.equal(detectDataOrActionIntent('Draft a V9 5-step digital lab curriculum'), true);
    assert.equal(detectPlaybookFromMessage('/inspect-db'), 'inspect_db');
    assert.equal(detectPlaybookFromMessage('/review-submissions'), 'review_submissions');
    assert.equal(detectPlaybookFromMessage('/draft-kit-v9'), 'draft_kit_v9');
  });
});

describe('Unified Two-Table Cascade Delete (products <-> projects)', () => {
  function createDeleteMockSupabase(seed: { products: any[]; projects: any[]; categories?: any[] }) {
    const tables: Record<string, any[]> = {
      products: seed.products.map((r) => ({ ...r })),
      projects: seed.projects.map((r) => ({ ...r })),
      categories: (seed.categories || []).map((r) => ({ ...r })),
    };
    const eventLog: string[] = [];

    const makeQuery = (table: string) => {
      let mode: 'select' | 'delete' = 'select';
      let selectAfterDelete = false;
      let limitCount: number | null = null;
      const filters: Array<(r: any) => boolean> = [];

      const run = async () => {
        const rows = tables[table] || [];
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));

        if (mode === 'delete') {
          eventLog.push(`db_delete:${table}:${matched.map((r) => r.id).join(',')}`);
          tables[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
          return {
            data: selectAfterDelete ? matched.map((r) => ({ id: r.id })) : null,
            error: null,
          };
        }

        const out = limitCount !== null ? matched.slice(0, limitCount) : matched;
        return { data: out, error: null };
      };

      const chain: any = {
        select: () => {
          if (mode === 'delete') selectAfterDelete = true;
          return chain;
        },
        delete: () => {
          mode = 'delete';
          return chain;
        },
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return chain;
        },
        order: () => chain,
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        maybeSingle: async () => {
          const res = await run();
          return { data: Array.isArray(res.data) ? res.data[0] || null : res.data, error: null };
        },
        then: (resolve: any, reject: any) => run().then(resolve, reject),
      };
      return chain;
    };

    return {
      tables,
      eventLog,
      from: (table: string) => makeQuery(table),
    };
  }

  it('cascades DELETE /api/store/products/:id and /projects/:id across BOTH tables, cleans exclusive media AFTER DB delete, removes from /api/mobile/catalog, returns 404 on missing ID, and isolates Spare Parts', async () => {
    const { createApp } = await import('../server');
    const prevAppKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'del-test-key';

    const sharedImg = 'https://xyz.supabase.co/storage/v1/object/public/catalog-media/products/shared.webp';
    const kit1Img = 'https://xyz.supabase.co/storage/v1/object/public/catalog-media/kits/radar-kit.webp';
    const kit2Img = 'https://xyz.supabase.co/storage/v1/object/public/catalog-media/kits/rover-kit.webp';
    const partImg = 'https://xyz.supabase.co/storage/v1/object/public/catalog-media/products/sensor.webp';

    const mockDb = createDeleteMockSupabase({
      products: [
        {
          id: 'prod-kit-1',
          slug: 'radar-kit',
          name: 'Radar Kit',
          product_type: 'kit',
          status: 'published',
          data: {
            id: 'prod-kit-1',
            slug: 'radar-kit',
            name: 'Radar Kit',
            product_type: 'kit',
            linkedProjectSlug: 'radar-kit',
            projectId: 'proj-kit-1',
            status: 'published',
            thumbnail: kit1Img,
            images: [kit1Img, sharedImg],
          },
        },
        {
          id: 'prod-kit-2',
          slug: 'rover-kit',
          name: 'Rover Kit',
          product_type: 'kit',
          status: 'published',
          data: {
            id: 'prod-kit-2',
            slug: 'rover-kit',
            name: 'Rover Kit',
            product_type: 'kit',
            linkedProjectSlug: 'rover-kit',
            projectId: 'proj-kit-2',
            status: 'published',
            thumbnail: kit2Img,
            images: [kit2Img, sharedImg],
          },
        },
        {
          id: 'prod-part-1',
          slug: 'hc-sr04-sensor',
          name: 'HC-SR04 Sensor',
          product_type: 'part',
          status: 'published',
          data: {
            id: 'prod-part-1',
            slug: 'hc-sr04-sensor',
            name: 'HC-SR04 Sensor',
            product_type: 'part',
            status: 'published',
            thumbnail: partImg,
            images: [partImg],
          },
        },
      ],
      projects: [
        {
          id: 'proj-kit-1',
          slug: 'radar-kit',
          title: 'Radar Kit',
          status: 'published',
          data: {
            id: 'proj-kit-1',
            slug: 'radar-kit',
            title: 'Radar Kit',
            productId: 'prod-kit-1',
            status: 'published',
            coverImage: kit1Img,
          },
        },
        {
          id: 'proj-kit-2',
          slug: 'rover-kit',
          title: 'Rover Kit',
          status: 'published',
          data: {
            id: 'proj-kit-2',
            slug: 'rover-kit',
            title: 'Rover Kit',
            productId: 'prod-kit-2',
            status: 'published',
            coverImage: kit2Img,
          },
        },
      ],
    });

    const removedPaths: string[] = [];
    const app = createApp({
      verifyToken: async (token: string) => {
        if (token === 'admin-tok') return { uid: 'uid-admin-1', email: 'admin@craftolearn.in', admin: true } as any;
        if (token === 'user-tok') return { uid: 'uid-user-1', email: 'user@craftolearn.in', admin: false } as any;
        throw new Error('Bad token');
      },
      storeSupabase: mockDb,
      storageRemoveFn: async (paths: string[]) => {
        mockDb.eventLog.push(`storage_remove:${paths.join(',')}`);
        removedPaths.push(...paths);
      },
      mobileCatalogFetcher: async () => ({
        products: mockDb.tables.products.filter((r) => r.status === 'published').map((r) => r.data),
        projects: mockDb.tables.projects.filter((r) => r.status === 'published').map((r) => r.data),
        categories: [],
      }),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = (srv.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Auth guards: 401 unauthenticated, 403 non-admin
      const unauth = await fetch(`${baseUrl}/api/store/products/prod-kit-1`, { method: 'DELETE' });
      assert.equal(unauth.status, 401);
      const nonAdmin = await fetch(`${baseUrl}/api/store/products/prod-kit-1`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer user-tok' },
      });
      assert.equal(nonAdmin.status, 403);

      // 2. Non-existent ID returns 404 (never silent 200)
      const missingRes = await fetch(`${baseUrl}/api/store/products/does-not-exist-id`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(missingRes.status, 404);
      const missingJson = (await missingRes.json()) as any;
      assert.equal(missingJson.ok, false);
      assert.equal(missingJson.deleted, false);

      // 3. Delete Kit 1 via DELETE /api/store/products/:productId -> removes BOTH tables & ONLY exclusive media AFTER DB delete
      const delKit1 = await fetch(`${baseUrl}/api/store/products/prod-kit-1`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(delKit1.status, 200);
      const delKit1Json = (await delKit1.json()) as any;
      assert.deepEqual(delKit1Json.deletedProductIds, ['prod-kit-1']);
      assert.deepEqual(delKit1Json.deletedProjectIds, ['proj-kit-1']);
      assert.equal(mockDb.tables.products.some((r) => r.id === 'prod-kit-1'), false);
      assert.equal(mockDb.tables.projects.some((r) => r.id === 'proj-kit-1'), false);
      // Storage remove happened strictly AFTER both DB deletes, and skipped shared.webp still used by Kit 2
      assert.deepEqual(removedPaths, ['kits/radar-kit.webp']);
      const dbProdIdx = mockDb.eventLog.findIndex((e) => e.startsWith('db_delete:products:prod-kit-1'));
      const dbProjIdx = mockDb.eventLog.findIndex((e) => e.startsWith('db_delete:projects:proj-kit-1'));
      const storageIdx = mockDb.eventLog.findIndex((e) => e.startsWith('storage_remove:kits/radar-kit.webp'));
      assert.ok(dbProdIdx >= 0 && dbProjIdx >= 0 && storageIdx > dbProdIdx && storageIdx > dbProjIdx);

      // Mobile catalog immediately excludes deleted Kit 1
      const mobCatRes = await fetch(`${baseUrl}/api/mobile/catalog`, {
        headers: { 'X-App-Key': 'del-test-key' },
      });
      assert.equal(mobCatRes.status, 200);
      const mobCatJson = (await mobCatRes.json()) as any;
      assert.equal(mobCatJson.data.products.some((p: any) => p.id === 'prod-kit-1'), false);
      assert.equal(mobCatJson.data.projects.some((p: any) => p.id === 'proj-kit-1'), false);

      // 4. Delete Kit 2 via DELETE /api/store/projects/:projectId -> removes BOTH tables & now cleans shared.webp too
      removedPaths.length = 0;
      const delKit2 = await fetch(`${baseUrl}/api/store/projects/proj-kit-2`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(delKit2.status, 200);
      const delKit2Json = (await delKit2.json()) as any;
      assert.deepEqual(delKit2Json.deletedProductIds, ['prod-kit-2']);
      assert.deepEqual(delKit2Json.deletedProjectIds, ['proj-kit-2']);
      assert.equal(mockDb.tables.products.some((r) => r.id === 'prod-kit-2'), false);
      assert.equal(mockDb.tables.projects.some((r) => r.id === 'proj-kit-2'), false);
      assert.equal(removedPaths.includes('kits/rover-kit.webp'), true);
      assert.equal(removedPaths.includes('products/shared.webp'), true);

      // 5. Delete Spare Part -> deletes ONLY products row without touching unrelated projects
      mockDb.tables.projects.push({
        id: 'proj-unrelated-1',
        slug: 'unrelated-lab',
        title: 'Unrelated Lab',
        status: 'published',
        data: { id: 'proj-unrelated-1', slug: 'unrelated-lab', title: 'Unrelated Lab' },
      });
      const delPart = await fetch(`${baseUrl}/api/store/products/prod-part-1`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-tok' },
      });
      assert.equal(delPart.status, 200);
      const delPartJson = (await delPart.json()) as any;
      assert.deepEqual(delPartJson.deletedProductIds, ['prod-part-1']);
      assert.deepEqual(delPartJson.deletedProjectIds, []);
      assert.equal(mockDb.tables.products.length, 0);
      assert.equal(mockDb.tables.projects.some((r) => r.id === 'proj-unrelated-1'), true);
    } finally {
      if (prevAppKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevAppKey;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Clean 5-Step Learn Overhaul & Admin Verification Fix', () => {
  it('normalizeGuideSteps always outputs exact 5 ordered steps and migrates legacy V9 curriculumSteps', async () => {
    const { normalizeGuideSteps, guideStepsToLegacyCurriculumSteps } = await import(
      '../server/lib/guideSteps'
    );

    const migrated = normalizeGuideSteps({
      title: 'Arduino Ultrasonic Radar Kit',
      slug: 'arduino-ultrasonic-radar-kit',
      difficulty: 'Beginner',
      estimatedBuildTime: '60 mins',
      curriculumSteps: [
        {
          id: 'c1',
          order: 1,
          stepType: 'intro',
          title: 'Intro',
          contentMarkdown: 'Build your own desktop ultrasonic sonar scanner.',
          bomItems: [
            { partName: 'Arduino Uno R3', qty: 1 },
            { partName: 'HC-SR04 Ultrasonic Sensor', qty: 1 },
          ],
        },
        {
          id: 'c2',
          order: 2,
          stepType: 'pin_config',
          title: 'Wiring',
          contentMarkdown: 'Connect trigger and echo pins carefully.',
          diagramImageUrl: 'https://www.craftolearn.in/diagrams/radar.webp',
          voltageWarning: 'Use 5V power only on Uno.',
          pinConnections: [{ from: 'Trig', to: 'D9', notes: 'Orange wire' }],
        },
        {
          id: 'c3',
          order: 3,
          stepType: 'code',
          title: 'Firmware',
          language: 'arduino',
          codeSnippet: 'void setup() { Serial.begin(9600); }\nvoid loop() {}',
          libraries: ['Servo'],
        },
        {
          id: 'c4',
          order: 4,
          stepType: 'submission',
          title: 'Submit',
          submissionPrompt: 'Upload a photo of your powered radar kit.',
        },
      ],
    });

    assert.equal(migrated.length, 5);
    assert.deepEqual(
      migrated.map((s) => s.stepType),
      ['intro', 'checklist', 'code', 'diagram', 'submit']
    );
    assert.equal(migrated[0].stepType, 'intro');
    assert.equal((migrated[1] as any).items.length, 2);
    assert.equal((migrated[2] as any).language, 'arduino');
    assert.equal((migrated[3] as any).diagramImageUrl, 'https://www.craftolearn.in/diagrams/radar.webp');
    assert.equal((migrated[3] as any).safetyNote, 'Use 5V power only on Uno.');
    assert.equal((migrated[3] as any).wiringNotes[0].from, 'Trig');
    assert.equal((migrated[4] as any).submissionPrompt, 'Upload a photo of your powered radar kit.');

    const legacyMirror = guideStepsToLegacyCurriculumSteps(migrated);
    assert.equal(legacyMirror.length, 4);
    assert.equal(legacyMirror[0].stepType, 'intro');
    assert.equal(legacyMirror[1].stepType, 'pin_config');
    assert.equal(legacyMirror[1].imageUrl, 'https://www.craftolearn.in/diagrams/radar.webp');
    assert.equal(legacyMirror[2].stepType, 'code');
    assert.equal(legacyMirror[3].stepType, 'submission');
  });

  it('sanitizeUploadFolder allows diagrams folder for admin uploads', () => {
    assert.equal(sanitizeUploadFolder('diagrams'), 'diagrams');
  });

  it('listAdminSubmissions resolves missing profile/project metadata and handles signed-URL failures without crashing', async () => {
    const { listAdminSubmissions } = await import('../server/lib/submissions');
    const signedUrlExpires: number[] = [];

    const tables: Record<string, any[]> = {
      submissions: [
        {
          id: 'sub-live',
          user_id: 'stu-1',
          project_id: 'proj-1',
          project_slug: 'radar-kit',
          status: 'pending',
          photo_path: 'stu-1/radar-kit/live.webp',
          photo_expires_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          submitted_at: new Date().toISOString(),
          data: { status: 'pending', projectSlug: 'radar-kit', userId: 'stu-1' },
        },
        {
          id: 'sub-broken',
          user_id: 'stu-1',
          project_id: 'proj-1',
          project_slug: 'radar-kit',
          status: 'pending',
          photo_path: 'stu-1/radar-kit/missing.webp',
          photo_expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          submitted_at: new Date().toISOString(),
          data: { status: 'pending', projectSlug: 'radar-kit', userId: 'stu-1' },
        },
      ],
      profiles: [{ id: 'stu-1', name: 'Aarav Patel', email: 'aarav@student.in' }],
      users: [],
      projects: [{ id: 'proj-1', slug: 'radar-kit', title: 'Arduino Ultrasonic Radar Kit', data: {} }],
      products: [],
    };

    const fakeSupabase: any = {
      from(table: string) {
        const filters: Array<(row: any) => boolean> = [];
        const query: any = {
          select: () => query,
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return query;
          },
          in: (col: string, vals: any[]) => {
            filters.push((r) => vals.includes(r[col]));
            return query;
          },
          order: () => query,
          limit: () => query,
          then: (resolve: any) => {
            const rows = (tables[table] || []).filter((r) => filters.every((fn) => fn(r)));
            return Promise.resolve({ data: rows, error: null }).then(resolve);
          },
        };
        return query;
      },
      storage: {
        from() {
          return {
            async createSignedUrl(path: string, expiresIn: number) {
              signedUrlExpires.push(expiresIn);
              if (path.includes('missing')) {
                return { data: null, error: { message: 'Object not found' } };
              }
              return { data: { signedUrl: `https://signed.example/${path}?exp=${expiresIn}` }, error: null };
            },
          };
        },
      },
    };

    const items = await listAdminSubmissions({ supabase: fakeSupabase, status: 'all' });
    assert.equal(items.length, 2);
    const live = items.find((i) => i.id === 'sub-live')!;
    const broken = items.find((i) => i.id === 'sub-broken')!;
    assert.equal(live.studentName, 'Aarav Patel');
    assert.equal(live.studentEmail, 'aarav@student.in');
    assert.equal(live.projectTitle, 'Arduino Ultrasonic Radar Kit');
    assert.ok(live.photoUrl?.includes('live.webp'));
    assert.equal(live.photoSignedUrl, live.photoUrl);
    assert.equal(live.photoExpired, false);
    assert.equal(broken.photoUrl, null);
    assert.equal(broken.photoSignedUrl, null);
    assert.equal(broken.photoExpired, false);
    assert.ok(signedUrlExpires.every((exp) => exp === 30 * 60));
  });

  it('reviewSubmission approve is idempotent with blank signatures, and reject deep-links to ?step=5', async () => {
    const { reviewSubmission } = await import('../server/lib/submissions');
    const tables: Record<string, any[]> = {
      submissions: [
        {
          id: 'sub-approve',
          user_id: 'stu-2',
          project_id: 'proj-2',
          project_slug: 'smart-plant-kit',
          status: 'pending',
          photo_path: 'stu-2/smart-plant-kit/build.webp',
          photo_expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          submitted_at: new Date().toISOString(),
          data: {
            id: 'sub-approve',
            userId: 'stu-2',
            studentName: 'Meera Nair',
            studentEmail: 'meera@student.in',
            projectId: 'proj-2',
            projectSlug: 'smart-plant-kit',
            projectTitle: 'Smart Auto Plant Watering Kit',
            status: 'pending',
          },
        },
        {
          id: 'sub-reject',
          user_id: 'stu-2',
          project_id: 'proj-2',
          project_slug: 'smart-plant-kit',
          status: 'pending',
          photo_path: 'stu-2/smart-plant-kit/blur.webp',
          photo_expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          submitted_at: new Date().toISOString(),
          data: {
            id: 'sub-reject',
            userId: 'stu-2',
            studentName: 'Meera Nair',
            studentEmail: 'meera@student.in',
            projectId: 'proj-2',
            projectSlug: 'smart-plant-kit',
            projectTitle: 'Smart Auto Plant Watering Kit',
            status: 'pending',
          },
        },
      ],
      certificates: [],
      projects: [
        {
          id: 'proj-2',
          slug: 'smart-plant-kit',
          title: 'Smart Auto Plant Watering Kit',
          data: { title: 'Smart Auto Plant Watering Kit', category: 'IoT', difficulty: 'Beginner' },
        },
      ],
      site_content: [
        {
          id: 'certificate_config',
          data: {
            issuerName: 'CraftoLearn by Origlena',
            certificatePrefix: 'CL-CERT',
            signatory1: { name: 'Jarjish Alam', signatureUrl: '', enabled: true },
            signatory2: { name: '', signatureUrl: '', enabled: false },
          },
        },
      ],
      user_notifications: [],
      push_tokens: [],
    };

    const fakeSupabase: any = {
      from(table: string) {
        const filters: Array<(row: any) => boolean> = [];
        let isSingle = false;
        let op: 'select' | 'insert' | 'upsert' | 'update' = 'select';
        let payload: any = null;

        const exec = async () => {
          const list = tables[table] || (tables[table] = []);
          if (op === 'insert') {
            list.push({ ...payload });
            return { data: isSingle ? payload : [payload], error: null };
          }
          if (op === 'upsert') {
            const idx = list.findIndex((r) => r.id === payload.id);
            if (idx >= 0) list[idx] = { ...list[idx], ...payload };
            else list.push({ ...payload });
            return { data: isSingle ? payload : [payload], error: null };
          }
          if (op === 'update') {
            for (let i = 0; i < list.length; i++) {
              if (filters.every((fn) => fn(list[i]))) {
                list[i] = { ...list[i], ...payload };
              }
            }
            return { data: null, error: null };
          }
          const matched = list.filter((r) => filters.every((fn) => fn(r)));
          return { data: isSingle ? matched[0] || null : matched, error: null };
        };

        const query: any = {
          select: () => query,
          insert: (p: any) => {
            op = 'insert';
            payload = p;
            return query;
          },
          upsert: (p: any) => {
            op = 'upsert';
            payload = p;
            return query;
          },
          update: (p: any) => {
            op = 'update';
            payload = p;
            return query;
          },
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return query;
          },
          in: (col: string, vals: any[]) => {
            filters.push((r) => vals.includes(r[col]));
            return query;
          },
          order: () => query,
          limit: () => query,
          maybeSingle: () => {
            isSingle = true;
            return exec();
          },
          single: () => {
            isSingle = true;
            return exec();
          },
          then: (resolve: any) => exec().then(resolve),
        };
        return query;
      },
      storage: {
        from() {
          return {
            async remove() {
              return { data: [], error: null };
            },
          };
        },
      },
    };

    const sentNotifs: Array<{ userId: string; payload: any }> = [];
    const firstApprove = await reviewSubmission({
      supabase: fakeSupabase,
      submissionId: 'sub-approve',
      adminUserId: 'admin-1',
      action: 'approve',
      note: 'Clean wiring!',
      notifyStudentFn: async (userId, payload) => {
        sentNotifs.push({ userId, payload });
      },
    });
    assert.ok(firstApprove.certificate?.certificateId);
    assert.equal(tables.certificates.length, 1);

    const secondApprove = await reviewSubmission({
      supabase: fakeSupabase,
      submissionId: 'sub-approve',
      adminUserId: 'admin-1',
      action: 'approve',
      note: 'Repeat click',
      notifyStudentFn: async (userId, payload) => {
        sentNotifs.push({ userId, payload });
      },
    });
    assert.equal((secondApprove as any).alreadyApproved, true);
    assert.equal(secondApprove.certificate?.certificateId, firstApprove.certificate?.certificateId);
    assert.equal(tables.certificates.length, 1);

    await reviewSubmission({
      supabase: fakeSupabase,
      submissionId: 'sub-reject',
      adminUserId: 'admin-1',
      action: 'reject',
      note: 'Photo is blurry',
      notifyStudentFn: async (userId, payload) => {
        sentNotifs.push({ userId, payload });
      },
    });
    const rejectNotif = sentNotifs.find((n) => n.payload?.title === 'Submission Needs Update');
    assert.ok(rejectNotif);
    assert.equal(rejectNotif.payload?.actionUrl, '/learn/smart-plant-kit?step=5');
  });
});

describe('Learn Unlock Pipeline, Multi-Model Registry & Agent Capability Manifest', () => {
  const createInMemorySupabase = (seed: Record<string, any[]> = {}) => {
    const tables: Record<string, any[]> = {
      products: [],
      projects: [],
      orders: [],
      user_entitlements: [],
      user_progress: [],
      submissions: [],
      certificates: [],
      users: [],
      ...seed,
    };

    const matchesFilters = (row: any, filters: Array<{ col: string; val: any }>) =>
      filters.every((f) => String(row?.[f.col] ?? '') === String(f.val ?? ''));

    return {
      tables,
      from(tableName: string) {
        if (!tables[tableName]) tables[tableName] = [];
        const rows = tables[tableName];
        const filters: Array<{ col: string; val: any }> = [];
        let op: 'select' | 'upsert' | 'insert' | 'update' = 'select';
        let payload: any = null;
        let singleMode: 'maybe' | 'single' | null = null;
        let maxRows: number | null = null;

        const exec = async () => {
          if (op === 'upsert') {
            const list = Array.isArray(payload) ? payload : [payload];
            const out: any[] = [];
            for (const item of list) {
              const idx = rows.findIndex((r) => String(r.id) === String(item.id));
              if (idx >= 0) {
                rows[idx] = { ...rows[idx], ...item };
                out.push(rows[idx]);
              } else {
                rows.push({ ...item });
                out.push(item);
              }
            }
            return { data: singleMode ? out[0] || null : out, error: null };
          }
          if (op === 'insert') {
            const item = { ...payload };
            rows.push(item);
            return { data: singleMode ? item : [item], error: null };
          }
          if (op === 'update') {
            const updated: any[] = [];
            for (let i = 0; i < rows.length; i++) {
              if (matchesFilters(rows[i], filters)) {
                rows[i] = { ...rows[i], ...payload };
                updated.push(rows[i]);
              }
            }
            return { data: singleMode ? updated[0] || null : updated, error: null };
          }
          let matched = rows.filter((r) => matchesFilters(r, filters));
          if (maxRows !== null) matched = matched.slice(0, maxRows);
          if (singleMode === 'maybe' || singleMode === 'single') {
            return { data: matched[0] || null, error: null };
          }
          return { data: matched, error: null };
        };

        const query: any = {
          select() {
            op = 'select';
            return query;
          },
          upsert(val: any) {
            op = 'upsert';
            payload = val;
            return query;
          },
          insert(val: any) {
            op = 'insert';
            payload = val;
            return query;
          },
          update(val: any) {
            op = 'update';
            payload = val;
            return query;
          },
          eq(col: string, val: any) {
            filters.push({ col, val });
            return query;
          },
          order() {
            return query;
          },
          limit(n: number) {
            maxRows = n;
            return query;
          },
          maybeSingle() {
            singleMode = 'maybe';
            return exec();
          },
          single() {
            singleMode = 'single';
            return exec();
          },
          then: (resolve: any, reject?: any) => exec().then(resolve, reject),
        };
        return query;
      },
    };
  };

  it('auto-heals missing entitlements for paid/confirmed kit orders and strictly blocks spare parts', async () => {
    const {
      grantKitEntitlementsForOrder,
      resolveUserUnlockedKits,
      buildUserLearnHubPayload,
    } = await import('../server/lib/entitlements');
    const { attachOrderLabMeta } = await import('../server/lib/orderLab');

    const sb = createInMemorySupabase({
      users: [{ id: 'stu-1', email: 'student@example.com', data: { name: 'Aarav' } }],
      products: [
        {
          id: 'prod-kit-1',
          slug: 'smart-plant-kit',
          name: 'Smart Plant Watering Kit',
          product_type: 'kit',
          status: 'published',
          data: { linkedProjectSlug: 'smart-plant-kit', product_type: 'kit' },
        },
        {
          id: 'prod-part-1',
          slug: 'esp32-devkit-v1',
          name: 'ESP32 DevKit V1',
          product_type: 'part',
          status: 'published',
          data: { product_type: 'part', linkedProjectSlug: null },
        },
      ],
      projects: [
        {
          id: 'proj-kit-1',
          slug: 'smart-plant-kit',
          title: 'Smart Plant Watering Kit',
          status: 'published',
          data: { productId: 'prod-kit-1', difficulty: 'Beginner' },
        },
      ],
      orders: [
        {
          id: 'ORD-KIT-101',
          user_id: 'stu-1',
          payment_status: 'pending',
          order_status: 'confirmed',
          items: null,
          data: {
            orderNumber: 'CL-101',
            orderStatus: 'confirmed',
            items: [
              {
                productId: 'prod-kit-1',
                productType: 'kit',
                title: 'Smart Plant Watering Kit',
                projectSlug: 'smart-plant-kit',
              },
            ],
          },
        },
        {
          id: 'ORD-PART-202',
          user_id: 'stu-part-only',
          payment_status: 'paid',
          order_status: 'delivered',
          items: [
            {
              productId: 'prod-part-1',
              product_type: 'part',
              productSlug: 'esp32-devkit-v1',
              linkedProjectSlug: 'esp32-devkit-v1',
            },
          ],
          data: {},
        },
      ],
    });

    const kitMeta = attachOrderLabMeta(sb.tables.orders[0]);
    assert.equal(kitMeta.hasDigitalLab, true);
    assert.equal(kitMeta.hasLearnGuide, true);
    assert.deepEqual(kitMeta.unlockedSlugs, ['smart-plant-kit']);

    const partMeta = attachOrderLabMeta(sb.tables.orders[1]);
    assert.equal(partMeta.hasDigitalLab, false);
    assert.equal(partMeta.hasLearnGuide, false);
    assert.deepEqual(partMeta.unlockedSlugs, []);

    const grantRes = await grantKitEntitlementsForOrder(sb, 'ORD-KIT-101');
    assert.equal(grantRes.ok, true);
    assert.deepEqual(grantRes.grantedSlugs, ['smart-plant-kit']);
    assert.ok(sb.tables.user_entitlements.length >= 1);

    const unlockedStu1 = await resolveUserUnlockedKits(sb, 'stu-1', { autoHeal: false });
    assert.ok(unlockedStu1.unlockedSlugs.includes('smart-plant-kit'));

    const partGrant = await grantKitEntitlementsForOrder(sb, 'ORD-PART-202');
    assert.equal(partGrant.grantedSlugs.length, 0);
    assert.equal(partGrant.skippedParts.length, 1);

    const unlockedPartOnly = await resolveUserUnlockedKits(sb, 'stu-part-only', { autoHeal: false });
    assert.equal(unlockedPartOnly.unlockedSlugs.length, 0);

    const hubStu1 = await buildUserLearnHubPayload(sb, 'stu-1', { autoHeal: false });
    assert.equal(hubStu1.totalUnlocked, 1);
    assert.equal(hubStu1.kits[0].unlocked, true);

    const hubPartOnly = await buildUserLearnHubPayload(sb, 'stu-part-only', { autoHeal: false });
    assert.equal(hubPartOnly.totalUnlocked, 0);
    assert.equal(hubPartOnly.kits[0].unlocked, false);
  });

  it('registers 3 Gemini, 3 Groq, and 4 OpenRouter models and fails over on HTTP 404/429/400 tool_use_failed', async () => {
    const {
      getProviderRegistry,
      callLLMWithFailover,
      resolveCandidateChain,
    } = await import('../server/lib/aiProviders');

    const prevGem = process.env.GEMINI_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;
    const prevOr = process.env.OPENROUTER_API_KEY;
    process.env.GEMINI_API_KEY = 'test-gem-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.OPENROUTER_API_KEY = 'test-or-key';

    try {
      const reg = getProviderRegistry();
      const gem = reg.find((p) => p.id === 'gemini');
      const groq = reg.find((p) => p.id === 'groq');
      const or = reg.find((p) => p.id === 'openrouter');

      assert.equal(gem?.models.length, 3);
      assert.equal(groq?.models.length, 3);
      assert.ok((or?.models.length || 0) >= 4);
      assert.ok(gem?.models.some((m) => m.id === 'gemini-2.5-flash-lite'));
      assert.ok(groq?.models.some((m) => m.id === 'meta-llama/llama-4-scout-17b-16e-instruct'));
      assert.ok(groq?.models.some((m) => m.id === 'qwen/qwen3-32b'));
      assert.ok(or?.models.some((m) => m.id === 'openai/gpt-4.1'));
      assert.ok(or?.models.some((m) => m.id === 'google/gemini-2.5-pro'));

      const deepChain = resolveCandidateChain({ provider: 'auto', complexity: 'deep' });
      assert.equal(deepChain[0].provider, 'gemini');
      assert.equal(deepChain[0].model, 'gemini-2.5-pro');
      assert.equal(deepChain[1].provider, 'openrouter');
      assert.equal(deepChain[1].model, 'anthropic/claude-sonnet-4');

      let callCount = 0;
      const mockFetch = (async () => {
        callCount++;
        if (callCount === 1) {
          return new Response(JSON.stringify({ error: { message: 'Model not found' } }), { status: 404 });
        }
        if (callCount === 2) {
          return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 });
        }
        if (callCount === 3) {
          return new Response(
            JSON.stringify({ error: { code: 'tool_use_failed', message: 'tool_use_failed' } }),
            { status: 400 }
          );
        }
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'All systems healthy.' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
          { status: 200 }
        );
      }) as typeof fetch;

      const res = await callLLMWithFailover({
        provider: 'auto',
        complexity: 'deep',
        systemPrompt: 'Test',
        messages: [{ role: 'user', content: 'Audit' }],
        fetchImpl: mockFetch,
      });
      assert.equal(res.response.text, 'All systems healthy.');
      assert.equal(res.fallbackTrail.length, 4);
      assert.equal(res.fallbackTrail[0].status, 404);
      assert.equal(res.fallbackTrail[1].status, 429);
      assert.equal(res.fallbackTrail[2].status, 400);
      assert.ok(res.fallbackTrail[0].reason);
      assert.equal(res.fallbackTrail[3].ok, true);
    } finally {
      if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGem;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
      if (prevOr === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = prevOr;
    }
  });

  it('maintains zero drift between agentCapabilityManifest.ts and adminAgentTools.ts and executes unlock diagnostics/repair', async () => {
    const {
      getAllRegisteredManifestToolNames,
      SITE_CAPABILITY_VERSION,
    } = await import('../server/lib/agentCapabilityManifest');
    const {
      ADMIN_AGENT_TOOL_DEFS,
      TOOL_TIER_MAP,
      executeAdminAgentTool,
      executeConfirmedAction,
    } = await import('../server/lib/adminAgentTools');

    const manifestTools = new Set(getAllRegisteredManifestToolNames());
    const defTools = new Set(ADMIN_AGENT_TOOL_DEFS.map((t) => t.name));
    const mapTools = new Set(Object.keys(TOOL_TIER_MAP));

    assert.ok(SITE_CAPABILITY_VERSION);
    for (const tool of manifestTools) {
      assert.ok(defTools.has(tool), `Manifest tool "${tool}" missing from ADMIN_AGENT_TOOL_DEFS`);
      assert.ok(mapTools.has(tool), `Manifest tool "${tool}" missing from TOOL_TIER_MAP`);
    }
    for (const tool of defTools) {
      assert.ok(manifestTools.has(tool), `Tool "${tool}" missing from agentCapabilityManifest.ts`);
    }

    const sb = createInMemorySupabase({
      users: [{ id: 'u-diag', email: 'buyer@craftolearn.in', data: {} }],
      products: [
        {
          id: 'p-kit',
          slug: 'radar-kit',
          name: 'Radar Kit',
          product_type: 'kit',
          status: 'published',
          data: { linkedProjectSlug: 'radar-kit', product_type: 'kit' },
        },
      ],
      projects: [{ id: 'proj-radar', slug: 'radar-kit', title: 'Radar Kit', status: 'published', data: {} }],
      orders: [
        {
          id: 'ORD-REPAIR-1',
          user_id: 'u-diag',
          payment_status: 'paid',
          order_status: 'confirmed',
          items: [{ productId: 'p-kit', productType: 'kit', projectSlug: 'radar-kit', title: 'Radar Kit' }],
          data: {},
        },
      ],
    });

    const ctx = {
      supabase: sb,
      adminUser: { uid: 'admin-1', email: 'admin@craftolearn.in' },
      actionSecret: 'test-secret-for-repair',
      createdDrafts: [],
      pendingActions: [] as any[],
      quickLinks: [],
      tablePreviews: [],
    };

    const diagRes = await executeAdminAgentTool(
      'diagnose_user_learn_unlock',
      { userEmailOrId: 'buyer@craftolearn.in', orderIdOrSlug: 'radar-kit' },
      ctx
    );
    assert.equal(diagRes.ok, true);
    assert.equal(diagRes.tier, 1);
    assert.ok(diagRes.data.orders[0].missingEntitlement);

    const proposeRes = await executeAdminAgentTool(
      'propose_repair_order_entitlements',
      { orderId: 'ORD-REPAIR-1' },
      ctx
    );
    assert.equal(proposeRes.ok, true);
    assert.equal(proposeRes.tier, 3);
    assert.equal(ctx.pendingActions.length, 1);

    const execRes = await executeConfirmedAction({
      supabase: sb,
      adminUser: ctx.adminUser,
      actionToken: ctx.pendingActions[0].actionToken,
      actionSecret: ctx.actionSecret,
    });
    assert.equal(execRes.ok, true);
    if (execRes.ok) {
      assert.deepEqual(execRes.affectedEntity.grantedSlugs, ['radar-kit']);
    }
  });
});

describe('5-Step Learn Polish: Draft Sanitization, WiringNotes, Checklist Qty & Photo Countdown', () => {
  it('strips internal draft markers and raw markdown without modifying firmware codeSnippet', async () => {
    const { normalizeGuideSteps, formatPhotoCountdown } = await import('../server/lib/guideSteps');

    const rawCode = `// *Pointer math & C++ comment\n#include <Servo.h>\nint *ptr = nullptr; // **keep exact**\nvoid loop() {}`;
    const steps = normalizeGuideSteps({
      title: '**Ultrasonic Radar Kit**',
      curriculumSteps: [
        {
          stepType: 'intro',
          title: 'Intro',
          contentMarkdown:
            'Welcome to the **Ultrasonic Radar** build guide! See [docs](https://www.craftolearn.in/guides/radar).\n\n*Bench Verification Required: check servo horn angle before shipping.*',
          bomItems: [
            { partName: '1x Arduino Uno R3', qty: 1 },
            { partName: '2 × SG90 Servo Motor', qty: 1 },
            { partName: '4x Jumper Wires (Male-Male)', qty: 4 },
          ],
        },
        {
          stepType: 'code',
          title: 'Upload Firmware',
          contentMarkdown: 'Open **Arduino IDE** and upload `radar.ino`.',
          codeLanguage: 'arduino',
          codeSnippet: rawCode,
        },
        {
          stepType: 'pin_config',
          title: 'Wiring Diagram',
          imageUrl: 'https:\\/\\/cdn.craftolearn.in\\/diagrams\\/radar.webp',
          contentMarkdown:
            '- HC-SR04 VCC -> 5V (Red wire)\n- HC-SR04 GND -> GND (Black wire)\n\n*Bench Verification Required: confirm exact pin labels before publishing.*',
          voltageWarning: '**Caution:** Always disconnect `USB` while wiring.',
          pinConfigs: [
            JSON.stringify(
              JSON.stringify([
                { from: 'HC-SR04 VCC\\/IN', to: 'Arduino 5V', note: 'Red wire' },
                { from: 'Servo Signal', to: 'D9\\/PWM', note: 'Orange wire' },
              ])
            ),
          ],
        },
      ],
    });

    assert.equal(steps.length, 5);
    const intro = steps[0];
    assert.equal(intro.stepType, 'intro');
    if (intro.stepType === 'intro') {
      assert.ok(!intro.overview.includes('**'));
      assert.ok(!intro.overview.includes('Bench Verification Required'));
      assert.ok(intro.overview.includes('Ultrasonic Radar'));
      assert.ok(intro.overview.includes('docs'));
      assert.ok(!intro.overview.includes(']('));
    }

    const checklist = steps[1];
    assert.equal(checklist.stepType, 'checklist');
    if (checklist.stepType === 'checklist') {
      assert.deepEqual(checklist.items, [
        { name: 'Arduino Uno R3', qty: 1 },
        { name: 'SG90 Servo Motor', qty: 2 },
        { name: 'Jumper Wires (Male-Male)', qty: 4 },
      ]);
    }

    const code = steps[2];
    assert.equal(code.stepType, 'code');
    if (code.stepType === 'code') {
      assert.equal(code.codeSnippet, rawCode);
      assert.equal(code.instructions, 'Open Arduino IDE and upload radar.ino.');
    }

    const diagram = steps[3];
    assert.equal(diagram.stepType, 'diagram');
    if (diagram.stepType === 'diagram') {
      assert.equal(diagram.diagramImageUrl, 'https://cdn.craftolearn.in/diagrams/radar.webp');
      assert.equal(diagram.caption, undefined);
      assert.equal(diagram.safetyNote, 'Caution: Always disconnect USB while wiring.');
      assert.deepEqual(diagram.wiringNotes, [
        { from: 'HC-SR04 VCC/IN', to: 'Arduino 5V', note: 'Red wire' },
        { from: 'Servo Signal', to: 'D9/PWM', note: 'Orange wire' },
      ]);
    }

    // Caption retains clean explanatory prose with raw list markers & draft notes stripped
    const stepsWithExplicitCaption = normalizeGuideSteps({
      title: 'Test Kit',
      guideSteps: [
        { stepType: 'intro', title: 'Intro', overview: 'Hello' },
        { stepType: 'checklist', title: 'Checklist', items: [] },
        { stepType: 'code', title: 'Code', language: 'arduino', codeSnippet: '' },
        {
          stepType: 'diagram',
          title: 'Diagram',
          diagramImageUrl: '/diag.png',
          caption: '- Check **5V rail** before power on\n- Keep *common GND*\n\n*Bench Verification Required: confirm exact pin labels before publishing.*',
          wiringNotes: ['Trigger Pin -> D10 (PWM)'],
        },
        { stepType: 'submit', title: 'Submit', submissionPrompt: 'Upload photo' },
      ],
    });
    const d2 = stepsWithExplicitCaption[3];
    if (d2.stepType === 'diagram') {
      assert.equal(d2.caption, 'Check 5V rail before power on\nKeep common GND');
      assert.deepEqual(d2.wiringNotes, [{ from: 'Trigger Pin', to: 'D10', note: 'PWM' }]);
    }

    assert.equal(formatPhotoCountdown(110), '4d 14h left');
    assert.equal(formatPhotoCountdown(24), '1d left');
    assert.equal(formatPhotoCountdown(5), '5h left');
    assert.equal(formatPhotoCountdown(0), 'Expired');
    assert.equal(formatPhotoCountdown(null), '5 days retention');
  });
});

describe('Project Kit Checkout (item_type="project") & ORD-2026-DA1E14 Auto-Heal Regression', () => {
  const createDa1e14Supabase = (extraSeed: Record<string, any[]> = {}) => {
    const tables: Record<string, any[]> = {
      products: [
        {
          id: '08f6e12d-2fd7-48d1-a9ad-6c4501a9365d',
          slug: 'smart-auto-plant-watering-system-kit',
          name: 'Smart Auto Plant Watering System Kit',
          product_type: 'kit',
          status: 'published',
          price: 1499,
          stock: 15,
          data: {
            product_type: 'kit',
            linkedProjectSlug: 'smart-auto-plant-watering-system-kit',
            projectId: '2b13e0af-68ce-46d0-ba04-164d61ec1946',
            price: 1499,
            stock: 15,
          },
        },
        {
          id: 'part-soil-sensor-01',
          slug: 'capacitive-soil-moisture-sensor',
          name: 'Capacitive Soil Moisture Sensor',
          product_type: 'part',
          status: 'published',
          price: 199,
          stock: 40,
          data: {
            product_type: 'part',
            linkedProjectSlug: null,
            price: 199,
            stock: 40,
          },
        },
      ],
      projects: [
        {
          id: '2b13e0af-68ce-46d0-ba04-164d61ec1946',
          slug: 'smart-auto-plant-watering-system-kit',
          title: 'Smart Auto Plant Watering System Kit',
          status: 'published',
          stock: 15,
          data: {
            slug: 'smart-auto-plant-watering-system-kit',
            productId: '08f6e12d-2fd7-48d1-a9ad-6c4501a9365d',
            kitPrice: 1499,
            stock: 15,
          },
        },
      ],
      orders: [],
      user_entitlements: [],
      user_progress: [],
      submissions: [],
      certificates: [],
      coupons: [],
      users: [{ id: 'u-da1e14', email: 'android-buyer@craftolearn.in', data: { name: 'Riya Sen' } }],
      ...extraSeed,
    };

    const matchesFilters = (row: any, filters: Array<{ col: string; val: any }>) =>
      filters.every((f) => String(row?.[f.col] ?? '') === String(f.val ?? ''));

    return {
      tables,
      from(tableName: string) {
        if (!tables[tableName]) tables[tableName] = [];
        const rows = tables[tableName];
        const filters: Array<{ col: string; val: any }> = [];
        let op: 'select' | 'upsert' | 'insert' | 'update' = 'select';
        let payload: any = null;
        let singleMode: 'maybe' | 'single' | null = null;
        let maxRows: number | null = null;

        const exec = async () => {
          if (op === 'upsert') {
            const list = Array.isArray(payload) ? payload : [payload];
            const out: any[] = [];
            for (const item of list) {
              const idx = rows.findIndex((r) => String(r.id) === String(item.id));
              if (idx >= 0) {
                rows[idx] = { ...rows[idx], ...item };
                out.push(rows[idx]);
              } else {
                rows.push({ ...item });
                out.push(item);
              }
            }
            return { data: singleMode ? out[0] || null : out, error: null };
          }
          if (op === 'insert') {
            const item = { ...payload };
            rows.push(item);
            return { data: singleMode ? item : [item], error: null };
          }
          if (op === 'update') {
            const updated: any[] = [];
            for (let i = 0; i < rows.length; i++) {
              if (matchesFilters(rows[i], filters)) {
                rows[i] = { ...rows[i], ...payload };
                updated.push(rows[i]);
              }
            }
            return { data: singleMode ? updated[0] || null : updated, error: null };
          }
          let matched = rows.filter((r) => matchesFilters(r, filters));
          if (maxRows !== null) matched = matched.slice(0, maxRows);
          if (singleMode === 'maybe' || singleMode === 'single') {
            return { data: matched[0] || null, error: null };
          }
          return { data: matched, error: null };
        };

        const query: any = {
          select() {
            op = 'select';
            return query;
          },
          upsert(val: any) {
            op = 'upsert';
            payload = val;
            return query;
          },
          insert(val: any) {
            op = 'insert';
            payload = val;
            return query;
          },
          update(val: any) {
            op = 'update';
            payload = val;
            return query;
          },
          eq(col: string, val: any) {
            filters.push({ col, val });
            return query;
          },
          order() {
            return query;
          },
          limit(n: number) {
            maxRows = n;
            return query;
          },
          maybeSingle() {
            singleMode = 'maybe';
            return exec();
          },
          single() {
            singleMode = 'single';
            return exec();
          },
          then: (resolve: any, reject?: any) => exec().then(resolve, reject),
        };
        return query;
      },
    };
  };

  it('persists product_type="kit" and canonical project_slug for Android item_type="project" checkout while keeping spare parts blocked', async () => {
    const { createServerOrder } = await import('../server/lib/orders');

    const sb = createDa1e14Supabase();
    const { order } = await createServerOrder({
      uid: 'u-da1e14',
      userEmail: 'android-buyer@craftolearn.in',
      items: [
        {
          item_type: 'project',
          product_id: '2b13e0af-68ce-46d0-ba04-164d61ec1946',
          quantity: 1,
        },
        {
          item_type: 'product',
          product_id: 'part-soil-sensor-01',
          quantity: 2,
        },
      ],
      shippingAddress: {
        fullName: 'Riya Sen',
        email: 'android-buyer@craftolearn.in',
        phone: '9876543210',
        addressLine1: '12 Park Street',
        city: 'Kolkata',
        state: 'West Bengal',
        pincode: '700001',
      },
      supabaseOverride: sb,
    });

    assert.equal(order.hasDigitalLab, true);
    assert.deepEqual(order.unlockedLabSlugs, ['smart-auto-plant-watering-system-kit']);

    const storedRow = sb.tables.orders[0];
    assert.ok(storedRow);

    const kitItem = storedRow.items.find(
      (i: any) => i.product_id === '2b13e0af-68ce-46d0-ba04-164d61ec1946'
    );
    assert.ok(kitItem);
    assert.equal(kitItem.item_type, 'project');
    assert.equal(kitItem.product_type, 'kit');
    assert.equal(kitItem.project_id, '2b13e0af-68ce-46d0-ba04-164d61ec1946');
    assert.equal(kitItem.project_slug, 'smart-auto-plant-watering-system-kit');
    assert.equal(kitItem.synced_product_id, '08f6e12d-2fd7-48d1-a9ad-6c4501a9365d');

    const partItem = storedRow.items.find((i: any) => i.product_id === 'part-soil-sensor-01');
    assert.ok(partItem);
    assert.equal(partItem.product_type, 'part');
    assert.equal(partItem.project_slug, null);
    assert.equal(partItem.project_id, null);

    const uiKitItem = order.items.find(
      (i: any) => i.product_id === '2b13e0af-68ce-46d0-ba04-164d61ec1946'
    );
    assert.equal(uiKitItem?.productType, 'kit');
    assert.equal(uiKitItem?.linkedProjectSlug, 'smart-auto-plant-watering-system-kit');
    assert.equal(uiKitItem?.projectId, '2b13e0af-68ce-46d0-ba04-164d61ec1946');
    assert.equal(uiKitItem?.syncedProductId, '08f6e12d-2fd7-48d1-a9ad-6c4501a9365d');
  });

  it('auto-heals corrupted legacy paid order ORD-2026-DA1E14 and unlocks Learn Hub without affecting spare-part-only orders', async () => {
    const {
      hydrateOrdersWithProjectSlugs,
      resolveUserUnlockedKits,
      buildUserLearnHubPayload,
      diagnoseUserLearnUnlock,
    } = await import('../server/lib/entitlements');
    const { attachOrderLabMeta } = await import('../server/lib/orderLab');

    const corruptedOrder: Record<string, any> = {
      id: 'ORD-2026-DA1E14',
      user_id: 'u-da1e14',
      payment_status: 'paid',
      order_status: 'confirmed',
      items: [
        {
          item_type: 'project',
          product_id: '2b13e0af-68ce-46d0-ba04-164d61ec1946',
          product_type: 'part',
          project_slug: null,
          linkedProjectSlug: null,
          projectId: null,
          title: 'Smart Auto Plant Watering System Kit',
        },
      ],
      data: {
        id: 'ORD-2026-DA1E14',
        orderNumber: 'ORD-2026-DA1E14',
        paymentStatus: 'paid',
        orderStatus: 'confirmed',
        items: [
          {
            item_type: 'project',
            product_id: '2b13e0af-68ce-46d0-ba04-164d61ec1946',
            product_type: 'part',
            project_slug: null,
            linkedProjectSlug: null,
            projectId: null,
            title: 'Smart Auto Plant Watering System Kit',
          },
        ],
      },
    };

    const sparePartPaidOrder: Record<string, any> = {
      id: 'ORD-2026-PARTONLY',
      user_id: 'u-part-only',
      payment_status: 'paid',
      order_status: 'confirmed',
      items: [
        {
          item_type: 'product',
          product_id: 'part-soil-sensor-01',
          product_type: 'part',
          project_slug: null,
          linkedProjectSlug: null,
          projectId: null,
          title: 'Capacitive Soil Moisture Sensor',
        },
      ],
      data: {
        id: 'ORD-2026-PARTONLY',
        paymentStatus: 'paid',
        orderStatus: 'confirmed',
        items: [
          {
            item_type: 'product',
            product_id: 'part-soil-sensor-01',
            product_type: 'part',
            project_slug: null,
          },
        ],
      },
    };

    const sb = createDa1e14Supabase({
      orders: [corruptedOrder, sparePartPaidOrder],
      users: [
        { id: 'u-da1e14', email: 'android-buyer@craftolearn.in', data: { name: 'Riya Sen' } },
        { id: 'u-part-only', email: 'parts-buyer@craftolearn.in', data: { name: 'Kabir' } },
      ],
    });

    // Hydrate legacy order metadata before attaching Digital Lab summary
    const [hydrated] = await hydrateOrdersWithProjectSlugs(sb, [corruptedOrder]);
    assert.equal(hydrated.items[0].product_type, 'kit');
    assert.equal(hydrated.items[0].project_slug, 'smart-auto-plant-watering-system-kit');
    assert.equal(hydrated.items[0].linkedProjectSlug, 'smart-auto-plant-watering-system-kit');
    assert.equal(hydrated.items[0].projectId, '2b13e0af-68ce-46d0-ba04-164d61ec1946');
    assert.equal(hydrated.items[0].syncedProductId, '08f6e12d-2fd7-48d1-a9ad-6c4501a9365d');

    const withMeta = attachOrderLabMeta(hydrated);
    assert.equal(withMeta.hasDigitalLab, true);
    assert.deepEqual(withMeta.unlockedLabSlugs, ['smart-auto-plant-watering-system-kit']);

    // Synchronous auto-heal populates user_entitlements during read
    const unlocked = await resolveUserUnlockedKits(sb, 'u-da1e14', { autoHeal: true });
    assert.ok(unlocked.unlockedSlugs.includes('smart-auto-plant-watering-system-kit'));
    assert.ok(sb.tables.user_entitlements.length >= 1);

    const hub = await buildUserLearnHubPayload(sb, 'u-da1e14', { autoHeal: true });
    assert.equal(hub.totalUnlocked, 1);
    assert.equal(hub.kits[0].slug, 'smart-auto-plant-watering-system-kit');
    assert.equal(hub.kits[0].unlocked, true);

    const diag = await diagnoseUserLearnUnlock(sb, {
      userEmailOrId: 'android-buyer@craftolearn.in',
      orderIdOrSlug: 'smart-auto-plant-watering-system-kit',
    });
    assert.equal(diag.isTargetUnlocked, true);
    assert.deepEqual(diag.orders[0].kitSlugs, ['smart-auto-plant-watering-system-kit']);

    // Pure spare part order MUST remain completely locked
    const partOnlyHub = await buildUserLearnHubPayload(sb, 'u-part-only', { autoHeal: true });
    assert.equal(partOnlyHub.totalUnlocked, 0);
    assert.equal(partOnlyHub.kits[0].unlocked, false);
    assert.equal(attachOrderLabMeta(sparePartPaidOrder).hasDigitalLab, false);
  });
});

describe('Gmail SMTP Mailer, 6-Digit Email OTP & Admin AI Email Tools', () => {
  function createEmailMemorySupabase(seed: {
    profiles?: Array<Record<string, any>>;
    users?: Array<Record<string, any>>;
    email_otps?: Array<Record<string, any>>;
    email_logs?: Array<Record<string, any>>;
  } = {}) {
    const tables: Record<string, Array<Record<string, any>>> = {
      profiles: seed.profiles ? seed.profiles.map((r) => ({ ...r })) : [],
      users: seed.users ? seed.users.map((r) => ({ ...r })) : [],
      email_otps: seed.email_otps ? seed.email_otps.map((r) => ({ ...r })) : [],
      email_logs: seed.email_logs ? seed.email_logs.map((r) => ({ ...r })) : [],
    };
    const adminSignInCalled = { count: 0 };
    const createdUsers: Array<Record<string, any>> = [];

    const makeQuery = (table: string) => {
      const filters: Array<(row: Record<string, any>) => boolean> = [];
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let pendingUpdate: Record<string, any> | null = null;

      const applyOps = () => {
        let rows = (tables[table] || []).filter((r) => filters.every((fn) => fn(r)));
        if (orderCol) {
          rows = [...rows].sort((a, b) => {
            const cmp = String(a[orderCol!] ?? '').localeCompare(String(b[orderCol!] ?? ''));
            return orderAsc ? cmp : -cmp;
          });
        }
        if (limitCount !== null) rows = rows.slice(0, limitCount);
        return rows;
      };

      const execute = () => {
        if (pendingUpdate) {
          const matched = (tables[table] || []).filter((r) => filters.every((fn) => fn(r)));
          for (const row of matched) Object.assign(row, pendingUpdate);
          const out = matched.map((r) => ({ ...r }));
          return { data: out, error: null };
        }
        return { data: applyOps().map((r) => ({ ...r })), error: null };
      };

      const builder: any = {
        select: () => builder,
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return builder;
        },
        ilike: (col: string, val: any) => {
          const target = String(val ?? '').toLowerCase();
          filters.push((r) => String(r[col] ?? '').toLowerCase() === target);
          return builder;
        },
        is: (col: string, val: any) => {
          filters.push((r) => (val === null ? r[col] === null || r[col] === undefined : r[col] === val));
          return builder;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return builder;
        },
        limit: (n: number) => {
          limitCount = n;
          return builder;
        },
        maybeSingle: async () => {
          const rows = applyOps();
          return { data: rows[0] ? { ...rows[0] } : null, error: null };
        },
        insert: async (payload: Record<string, any> | Array<Record<string, any>>) => {
          const list = Array.isArray(payload) ? payload : [payload];
          tables[table] ||= [];
          for (const item of list) {
            tables[table].push({
              id: item.id || nodeCrypto.randomUUID(),
              created_at: item.created_at || new Date().toISOString(),
              ...item,
            });
          }
          return { data: list, error: null };
        },
        upsert: async (payload: Record<string, any>) => {
          tables[table] ||= [];
          const idx = tables[table].findIndex((r) => r.id === payload.id);
          if (idx >= 0) tables[table][idx] = { ...tables[table][idx], ...payload };
          else tables[table].push({ ...payload });
          return { data: [payload], error: null };
        },
        update: (patch: Record<string, any>) => {
          pendingUpdate = { ...patch };
          return builder;
        },
        then: (resolve: any, reject: any) => Promise.resolve(execute()).then(resolve, reject),
      };
      return builder;
    };

    const auth = {
      signInWithPassword: async () => {
        adminSignInCalled.count += 1;
        return { data: {}, error: { message: 'Should never call signInWithPassword on supabaseAdmin' } };
      },
      admin: {
        createUser: async (payload: Record<string, any>) => {
          const user = {
            id: `usr-${createdUsers.length + 1}`,
            email: payload.email,
            user_metadata: payload.user_metadata || {},
            created_at: new Date().toISOString(),
          };
          createdUsers.push(user);
          return { data: { user }, error: null };
        },
      },
    };

    return { tables, adminSignInCalled, createdUsers, from: makeQuery, auth };
  }

  it('sendEmail sends branded HTML from craftolearn@gmail.com, closes transporter, and logs to email_logs', async () => {
    const { sendEmail, renderBrandedEmail } = await import('../server/lib/mailer');
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    process.env.SMTP_USER = 'craftolearn@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';

    let closedCount = 0;
    let capturedAuth: any = null;
    let capturedMail: any = null;
    const sb = createEmailMemorySupabase();

    try {
      const res = await sendEmail({
        to: 'student@example.com',
        subject: 'Hello Maker\r\nInjectedHeader',
        html: renderBrandedEmail({ title: 'Welcome', bodyHtml: '<p>Hi!</p>', otpCode: '123456' }),
        text: 'Your code is 123456',
        category: 'otp',
        source: 'web',
        supabaseOverride: sb,
        createTransportFn: ((cfg: any) => {
          capturedAuth = cfg;
          return {
            sendMail: async (mail: any) => {
              capturedMail = mail;
              return { messageId: '<msg-001@gmail.com>' };
            },
            close: () => {
              closedCount += 1;
            },
          };
        }) as any,
      });

      assert.equal(res.ok, true);
      assert.equal(res.fromEmail, 'craftolearn@gmail.com');
      assert.equal(res.messageId, '<msg-001@gmail.com>');
      assert.equal(closedCount, 1);
      assert.equal(capturedAuth.pool, false);
      assert.equal(capturedAuth.auth.pass, 'abcdefghijklmnop');
      assert.equal(capturedMail.from, '"CraftoLearn" <craftolearn@gmail.com>');
      assert.equal(capturedMail.replyTo, 'craftolearn@gmail.com');
      assert.ok(!String(capturedMail.subject).includes('\n'));
      assert.ok(String(capturedMail.html).includes('123456'));
      assert.ok(String(capturedMail.text).includes('123456'));
      assert.equal(sb.tables.email_logs.length, 1);
      assert.equal(sb.tables.email_logs[0].status, 'sent');
      assert.equal(sb.tables.email_logs[0].to_email, 'student@example.com');
    } finally {
      if (prevUser === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = prevUser;
      if (prevPass === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = prevPass;
    }
  });

  it('sendEmail always includes both text and html even when caller provides only one', async () => {
    const { sendEmail } = await import('../server/lib/mailer');
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    const prevSupport = process.env.SUPPORT_EMAIL;
    process.env.SMTP_USER = 'craftolearn@gmail.com';
    process.env.SMTP_PASS = 'testpass12345678';
    process.env.SUPPORT_EMAIL = 'help@craftolearn.in';

    const captured: any[] = [];
    const transportFactory = (() => ({
      sendMail: async (mail: any) => {
        captured.push(mail);
        return { messageId: `<m-${captured.length}>` };
      },
      close: () => {},
    })) as any;

    try {
      await sendEmail({
        to: 'a@example.com',
        subject: 'Order update',
        html: '<p>Your order has shipped.</p>',
        category: 'order',
        source: 'server',
        createTransportFn: transportFactory,
      });
      await sendEmail({
        to: 'b@example.com',
        subject: 'Account notice',
        text: 'Plain notice line.',
        category: 'general',
        source: 'server',
        createTransportFn: transportFactory,
      });

      assert.equal(captured[0].replyTo, 'help@craftolearn.in');
      assert.ok(String(captured[0].text).includes('Your order has shipped.'));
      assert.ok(String(captured[0].html).includes('Your order has shipped.'));
      assert.ok(String(captured[1].text).includes('Plain notice line.'));
      assert.ok(String(captured[1].html).includes('Plain notice line.'));
    } finally {
      if (prevUser === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = prevUser;
      if (prevPass === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = prevPass;
      if (prevSupport === undefined) delete process.env.SUPPORT_EMAIL;
      else process.env.SUPPORT_EMAIL = prevSupport;
    }
  });

  it('requestEmailOtp enforces duplicate check, 60s cooldown, 5/hr email cap, and stores HMAC hash only', async () => {
    const { requestEmailOtp, hashEmailOtp } = await import('../server/lib/emailOtp');
    const sb = createEmailMemorySupabase({
      profiles: [{ id: 'existing-1', email: 'already@example.com' }],
    });
    const sentEmails: Array<{ to: string; subject: string; html: string; text: string }> = [];
    const sendFn = async (opts: any) => {
      sentEmails.push({ to: opts.to, subject: opts.subject, html: opts.html, text: opts.text });
      return {
        ok: true,
        configured: true,
        messageId: `<otp-${sentEmails.length}@gmail.com>`,
        fromEmail: 'craftolearn@gmail.com',
        toEmail: opts.to,
      };
    };

    const dup = await requestEmailOtp({
      supabaseOverride: sb,
      email: 'already@example.com',
      purpose: 'signup',
      sendEmailFn: sendFn,
      otpSecretOverride: 'test-otp-secret',
    } as any);
    assert.equal(dup.ok, false);
    assert.equal(dup.status, 409);
    assert.equal(sentEmails.length, 0);

    const t0 = Date.parse('2026-06-01T10:00:00Z');
    const first = await requestEmailOtp({
      supabaseOverride: sb,
      email: 'newmaker@example.com',
      purpose: 'signup',
      clientIp: '10.0.0.1',
      source: 'web',
      secretOverride: 'test-otp-secret',
      sendEmailFn: sendFn,
      nowMs: t0,
    });
    assert.equal(first.ok, true);
    assert.equal(first.status, 200);
    assert.equal(first.data?.cooldownSeconds, 60);
    assert.equal(sentEmails.length, 1);

    assert.equal(sentEmails[0].subject, 'Your CraftoLearn verification code');
    assert.ok(!sentEmails[0].subject.includes('!'));
    assert.ok(sentEmails[0].text.includes('CraftoLearn account signup'));
    assert.ok(sentEmails[0].text.includes('10 minutes'));
    assert.ok(sentEmails[0].text.includes('If you did not request this, you can safely ignore this email.'));
    assert.ok(sentEmails[0].html.includes('CraftoLearn account signup'));
    assert.ok(sentEmails[0].html.includes('If you did not request this, you can safely ignore this email.'));

    const codeMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
    assert.ok(codeMatch);
    const plaintextOtp = codeMatch[1];
    const stored = sb.tables.email_otps[0];
    assert.notEqual(stored.code_hash, plaintextOtp);
    assert.equal(stored.code_hash, hashEmailOtp('newmaker@example.com', 'signup', plaintextOtp, 'test-otp-secret'));

    // Immediate resend hits 60s cooldown
    const tooSoon = await requestEmailOtp({
      supabaseOverride: sb,
      email: 'newmaker@example.com',
      purpose: 'signup',
      clientIp: '10.0.0.1',
      secretOverride: 'test-otp-secret',
      sendEmailFn: sendFn,
      nowMs: t0 + 15_000,
    });
    assert.equal(tooSoon.ok, false);
    assert.equal(tooSoon.status, 429);
    assert.equal(tooSoon.retryAfterSeconds, 45);

    // Send 4 more codes spaced by 70 seconds -> total 5/hour OK, 6th hits 5/hour limit
    for (let i = 1; i <= 4; i += 1) {
      const r = await requestEmailOtp({
        supabaseOverride: sb,
        email: 'newmaker@example.com',
        purpose: 'signup',
        clientIp: '10.0.0.1',
        secretOverride: 'test-otp-secret',
        sendEmailFn: sendFn,
        nowMs: t0 + i * 70_000,
      });
      assert.equal(r.ok, true);
    }

    const sixth = await requestEmailOtp({
      supabaseOverride: sb,
      email: 'newmaker@example.com',
      purpose: 'signup',
      clientIp: '10.0.0.1',
      secretOverride: 'test-otp-secret',
      sendEmailFn: sendFn,
      nowMs: t0 + 5 * 70_000,
    });
    assert.equal(sixth.ok, false);
    assert.equal(sixth.status, 429);
  });

  it('completeVerifiedSignup validates password BEFORE consuming OTP, enforces 5-attempt lockout, single-use, and ephemeral sign-in', async () => {
    const { requestEmailOtp } = await import('../server/lib/emailOtp');
    const { completeVerifiedSignup } = await import('../server/lib/authHelpers');

    const sb = createEmailMemorySupabase();
    let lastOtp = '';
    const t0 = Date.parse('2026-06-01T11:00:00Z');
    await requestEmailOtp({
      supabaseOverride: sb,
      email: 'student.otp@example.com',
      purpose: 'signup',
      clientIp: '10.0.0.2',
      secretOverride: 'test-otp-secret',
      nowMs: t0,
      sendEmailFn: async (opts) => {
        const m = String(opts.text || '').match(/\b(\d{6})\b/);
        if (m) lastOtp = m[1];
        return { ok: true, configured: true, messageId: '<ok>', fromEmail: 'craftolearn@gmail.com', toEmail: opts.to };
      },
    });
    assert.match(lastOtp, /^\d{6}$/);

    let ephemeralSignInCount = 0;
    const fakeEphemeralFactory = () => ({
      auth: {
        signInWithPassword: async ({ email }: { email: string }) => {
          ephemeralSignInCount += 1;
          return {
            data: {
              session: { access_token: 'tok-123', refresh_token: 'ref-456', expires_at: 9999999999 },
              user: { id: 'usr-1', email, user_metadata: { full_name: 'Aarav' } },
            },
            error: null,
          };
        },
      },
    });

    // Weak password (< 6) MUST NOT consume the valid OTP
    const weak = await completeVerifiedSignup({
      name: 'Aarav',
      email: 'student.otp@example.com',
      password: '123',
      code: lastOtp,
      supabaseOverride: sb,
      createAuthClientFn: fakeEphemeralFactory,
      otpSecretOverride: 'test-otp-secret',
      nowMs: t0 + 1000,
    });
    assert.equal(weak.ok, false);
    assert.equal(weak.status, 400);
    assert.equal(sb.tables.email_otps[0].consumed_at, null);

    // Valid signup consumes OTP & uses ephemeral auth client (NEVER supabaseAdmin)
    const success = await completeVerifiedSignup({
      name: 'Aarav',
      email: 'student.otp@example.com',
      password: 'strongPassword1',
      code: lastOtp,
      supabaseOverride: sb,
      createAuthClientFn: fakeEphemeralFactory,
      otpSecretOverride: 'test-otp-secret',
      nowMs: t0 + 2000,
    });
    assert.equal(success.ok, true);
    assert.equal(success.status, 201);
    assert.equal(success.data?.access_token, 'tok-123');
    assert.equal(ephemeralSignInCount, 1);
    assert.equal(sb.adminSignInCalled.count, 0);
    assert.ok(sb.tables.email_otps[0].consumed_at);

    // Reusing the same OTP must fail
    const reuse = await completeVerifiedSignup({
      name: 'Aarav Two',
      email: 'student.otp2@example.com',
      password: 'strongPassword1',
      code: lastOtp,
      supabaseOverride: sb,
      createAuthClientFn: fakeEphemeralFactory,
      otpSecretOverride: 'test-otp-secret',
      nowMs: t0 + 3000,
    });
    assert.equal(reuse.ok, false);
    assert.equal(reuse.status, 400);

    // 5 wrong attempts lock out the OTP
    let lockOtp = '';
    await requestEmailOtp({
      supabaseOverride: sb,
      email: 'lockout@example.com',
      purpose: 'signup',
      secretOverride: 'test-otp-secret',
      nowMs: t0 + 10_000,
      sendEmailFn: async (opts) => {
        const m = String(opts.text || '').match(/\b(\d{6})\b/);
        if (m) lockOtp = m[1];
        return { ok: true, configured: true, messageId: '<ok2>', fromEmail: 'craftolearn@gmail.com', toEmail: opts.to };
      },
    });
    const wrongCode = lockOtp === '000000' ? '111111' : '000000';
    for (let i = 1; i <= 4; i += 1) {
      const attempt = await completeVerifiedSignup({
        name: 'Lock Test',
        email: 'lockout@example.com',
        password: 'password123',
        code: wrongCode,
        supabaseOverride: sb,
        createAuthClientFn: fakeEphemeralFactory,
        otpSecretOverride: 'test-otp-secret',
        nowMs: t0 + 11_000 + i * 100,
      });
      assert.equal(attempt.ok, false);
      assert.equal(attempt.status, 400);
    }
    const fifth = await completeVerifiedSignup({
      name: 'Lock Test',
      email: 'lockout@example.com',
      password: 'password123',
      code: wrongCode,
      supabaseOverride: sb,
      createAuthClientFn: fakeEphemeralFactory,
      otpSecretOverride: 'test-otp-secret',
      nowMs: t0 + 12_000,
    });
    assert.equal(fifth.ok, false);
    assert.equal(fifth.status, 429);
  });

  it('propose_send_email NEVER sends until explicit confirmation and get_email_activity reports quota', async () => {
    const { executeAdminAgentTool, executeConfirmedAction } = await import('../server/lib/adminAgentTools');
    const sb = createEmailMemorySupabase({
      email_logs: [
        {
          id: 'log-1',
          to_email: 'a@example.com',
          from_email: 'craftolearn@gmail.com',
          subject: 'OTP',
          category: 'otp',
          source: 'web',
          status: 'sent',
          created_at: new Date().toISOString(),
        },
      ],
    });
    const sent: any[] = [];
    const sendFn = async (opts: any) => {
      sent.push(opts);
      return {
        ok: true,
        configured: true,
        messageId: '<ai-mail-1@gmail.com>',
        fromEmail: 'craftolearn@gmail.com',
        toEmail: opts.to,
      };
    };

    const ctx = {
      supabase: sb,
      adminUser: { uid: 'admin-1', email: 'admin@craftolearn.in' },
      actionSecret: 'agent-secret-test',
      sendEmailFn: sendFn,
      createdDrafts: [],
      pendingActions: [] as any[],
      quickLinks: [],
    };

    const activity = await executeAdminAgentTool('get_email_activity', { limit: 10 }, ctx);
    assert.equal(activity.ok, true);
    assert.equal(activity.data.sentToday, 1);
    assert.equal(activity.data.dailySoftLimit, 400);

    const proposed = await executeAdminAgentTool(
      'propose_send_email',
      {
        toEmail: 'buyer@example.com',
        subject: 'Order ORD-100 Dispatched',
        bodyText: 'Hi!\nYour kit has shipped <script>alert(1)</script>',
        orderId: 'ORD-100',
      },
      ctx
    );
    assert.equal(proposed.ok, true);
    assert.equal(ctx.pendingActions.length, 1);
    assert.equal(ctx.pendingActions[0].actionType, 'send_email');
    assert.equal(sent.length, 0, 'Must NEVER auto-send during proposal');

    const executed = await executeConfirmedAction({
      supabase: sb,
      adminUser: { uid: 'admin-1', email: 'admin@craftolearn.in' },
      actionToken: ctx.pendingActions[0].actionToken,
      actionSecret: 'agent-secret-test',
      sendEmailFn: sendFn,
    });
    assert.equal(executed.ok, true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].category, 'ai_support');
    assert.equal(sent[0].source, 'admin_ai');
    assert.ok(!sent[0].html.includes('<script>'), 'Body HTML must escape user text');
  });

  it('POST /api/mobile/auth/otp/send enforces X-App-Key and succeeds with valid key', async () => {
    const { createApp } = await import('../server');
    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'mobile-secret-key-test';
    const sb = createEmailMemorySupabase();
    const sent: string[] = [];

    const app = createApp({
      emailSupabase: sb,
      otpSecretOverride: 'mobile-otp-secret',
      sendEmailFn: async (opts) => {
        sent.push(opts.to);
        return {
          ok: true,
          configured: true,
          messageId: '<mob-otp-1>',
          fromEmail: 'craftolearn@gmail.com',
          toEmail: opts.to,
        };
      },
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const unauthRes = await fetch(`${baseUrl}/api/mobile/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'android@example.com', purpose: 'signup' }),
      });
      assert.equal(unauthRes.status, 401);

      const badKeyRes = await fetch(`${baseUrl}/api/mobile/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Key': 'wrong-key' },
        body: JSON.stringify({ email: 'android@example.com', purpose: 'signup' }),
      });
      assert.equal(badKeyRes.status, 401);

      const okRes = await fetch(`${baseUrl}/api/mobile/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Key': 'mobile-secret-key-test' },
        body: JSON.stringify({ email: 'android@example.com', purpose: 'signup' }),
      });
      assert.equal(okRes.status, 200);
      const body = await okRes.json();
      assert.equal(body.ok, true);
      assert.equal(body.data.sent, true);
      assert.deepEqual(sent, ['android@example.com']);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
    }
  });
});

describe('Auth Audit, Unified User Sync & WhatsApp OTP (Mocked)', () => {
  function createAuthMemorySupabase(seed: Record<string, Array<Record<string, any>>> = {}) {
    const tables: Record<string, Array<Record<string, any>>> = {
      users: [],
      profiles: [],
      whatsapp_otps: [],
      email_otps: [],
      email_logs: [],
      ...seed,
    };
    const authUsers: Map<string, Record<string, any>> = new Map();

    const makeQuery = (table: string) => {
      const filters: Array<(row: Record<string, any>) => boolean> = [];
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let pendingUpdate: Record<string, any> | null = null;
      let wantCountOnly = false;
      let wantExactCount = false;

      const applyOps = () => {
        let rows = (tables[table] || []).filter((r) => filters.every((fn) => fn(r)));
        if (orderCol) {
          rows = [...rows].sort((a, b) => {
            const cmp = String(a[orderCol!] ?? '').localeCompare(String(b[orderCol!] ?? ''));
            return orderAsc ? cmp : -cmp;
          });
        }
        if (limitCount !== null) rows = rows.slice(0, limitCount);
        return rows;
      };

      const execute = () => {
        if (pendingUpdate) {
          const matched = (tables[table] || []).filter((r) => filters.every((fn) => fn(r)));
          for (const row of matched) Object.assign(row, pendingUpdate);
          return { data: matched.map((r) => ({ ...r })), error: null, count: matched.length };
        }
        const rows = applyOps();
        return {
          data: wantCountOnly ? null : rows.map((r) => ({ ...r })),
          error: null,
          count: wantExactCount ? rows.length : undefined,
        };
      };

      const builder: any = {
        select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.count === 'exact') wantExactCount = true;
          if (opts?.head) wantCountOnly = true;
          return builder;
        },
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return builder;
        },
        ilike: (col: string, val: any) => {
          const target = String(val ?? '').toLowerCase();
          filters.push((r) => String(r[col] ?? '').toLowerCase() === target);
          return builder;
        },
        in: (col: string, vals: any[]) => {
          const set = new Set(vals);
          filters.push((r) => set.has(r[col]));
          return builder;
        },
        gte: (col: string, val: any) => {
          filters.push((r) => String(r[col] ?? '') >= String(val ?? ''));
          return builder;
        },
        is: (col: string, val: any) => {
          filters.push((r) => (val === null ? r[col] === null || r[col] === undefined : r[col] === val));
          return builder;
        },
        or: (expr: string) => {
          const clauses = expr.split(',').map((c) => c.trim()).filter(Boolean);
          filters.push((r) =>
            clauses.some((clause) => {
              const m = clause.match(/^data->>(\w+)\.eq\.(.+)$/);
              if (m) return String(r?.data?.[m[1]] ?? '') === m[2];
              const m2 = clause.match(/^(\w+)\.eq\.(.+)$/);
              if (m2) return String(r?.[m2[1]] ?? '') === m2[2];
              return false;
            })
          );
          return builder;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return builder;
        },
        limit: (n: number) => {
          limitCount = n;
          return builder;
        },
        maybeSingle: async () => {
          const rows = applyOps();
          return { data: rows[0] ? { ...rows[0] } : null, error: null };
        },
        single: async () => {
          const rows = execute().data || [];
          if (!rows[0]) return { data: null, error: { message: 'Row not found' } };
          return { data: { ...rows[0] }, error: null };
        },
        insert: (payload: Record<string, any> | Array<Record<string, any>>) => {
          const list = Array.isArray(payload) ? payload : [payload];
          tables[table] ||= [];
          const inserted = list.map((item) => {
            const row = {
              id: item.id || nodeCrypto.randomUUID(),
              created_at: item.created_at || new Date().toISOString(),
              ...item,
            };
            tables[table].push(row);
            return row;
          });
          const insertBuilder: any = {
            select: () => insertBuilder,
            single: async () => ({ data: { ...inserted[0] }, error: null }),
            then: (resolve: any, reject: any) =>
              Promise.resolve({ data: inserted, error: null }).then(resolve, reject),
          };
          return insertBuilder;
        },
        upsert: async (payload: Record<string, any>) => {
          tables[table] ||= [];
          const idx = tables[table].findIndex((r) => r.id === payload.id);
          if (idx >= 0) tables[table][idx] = { ...tables[table][idx], ...payload };
          else tables[table].push({ ...payload });
          return { data: [payload], error: null };
        },
        update: (patch: Record<string, any>) => {
          pendingUpdate = { ...patch };
          return builder;
        },
        then: (resolve: any, reject: any) => Promise.resolve(execute()).then(resolve, reject),
      };
      return builder;
    };

    const auth = {
      admin: {
        createUser: async (payload: Record<string, any>) => {
          const user = {
            id: `wa-usr-${authUsers.size + 1}`,
            email: payload.email,
            phone: payload.phone,
            user_metadata: payload.user_metadata || {},
            created_at: new Date().toISOString(),
          };
          authUsers.set(user.id, user);
          return { data: { user }, error: null };
        },
        getUserById: async (id: string) => {
          const u = authUsers.get(id);
          return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'Not found' } };
        },
        updateUserById: async (id: string, attrs: Record<string, any>) => {
          const existing = authUsers.get(id);
          if (!existing) return { data: { user: null }, error: { message: 'Not found' } };
          const updated = {
            ...existing,
            user_metadata: { ...(existing.user_metadata || {}), ...(attrs.user_metadata || {}) },
          };
          authUsers.set(id, updated);
          return { data: { user: updated }, error: null };
        },
        listUsers: async () => ({ data: { users: Array.from(authUsers.values()) }, error: null }),
        generateLink: async ({ email }: { email: string }) => ({
          data: { properties: { hashed_token: `hash-for-${email}` } },
          error: null,
        }),
      },
    };

    return { tables, authUsers, from: makeQuery, auth };
  }

  it('upsertUnifiedUserRecord normalizes email/phone/role, preserves admin role, and updates last_login_at across providers', async () => {
    const { upsertUnifiedUserRecord, isUserBlockedInDb } = await import('../server/lib/userSync');
    const sb = createAuthMemorySupabase();

    // email_otp with legacy 'student' role -> 'customer'
    const otpSync = await upsertUnifiedUserRecord({
      supabaseOverride: sb,
      id: 'u-1',
      email: '  Student@CraftoLearn.in ',
      phone: '098765-43210',
      name: 'Riya',
      authProvider: 'email_otp',
      role: 'student',
      emailVerified: true,
    });
    assert.equal(otpSync.ok, true);
    assert.equal(otpSync.role, 'customer');
    assert.equal(otpSync.email, 'student@craftolearn.in');
    assert.equal(otpSync.phone, '+919876543210');
    assert.equal(sb.tables.users[0].role, 'customer');
    assert.equal(sb.tables.users[0].auth_provider, 'email_otp');
    assert.ok(sb.tables.users[0].last_login_at);
    assert.equal(sb.tables.profiles[0].role, 'student');

    // Existing admin role must NEVER be downgraded by email_password login sync
    sb.tables.users.push({
      id: 'admin-1',
      email: 'admin@craftolearn.in',
      name: 'Founder',
      role: 'admin',
      auth_provider: 'email_password',
      is_blocked: false,
      last_login_at: '2026-01-01T00:00:00.000Z',
      data: { role: 'admin', isBlocked: false },
    });
    const adminSync = await upsertUnifiedUserRecord({
      supabaseOverride: sb,
      id: 'admin-1',
      email: 'ADMIN@craftolearn.in',
      authProvider: 'email_password',
      role: 'customer',
      preserveExistingRole: true,
    });
    assert.equal(adminSync.ok, true);
    assert.equal(adminSync.role, 'admin');
    assert.notEqual(
      sb.tables.users.find((u) => u.id === 'admin-1')?.last_login_at,
      '2026-01-01T00:00:00.000Z'
    );

    // whatsapp_otp sync stores phone + provider cleanly
    const waSync = await upsertUnifiedUserRecord({
      supabaseOverride: sb,
      id: 'u-wa',
      email: 'wa_919123456789@phone.craftolearn.local',
      phone: '+91 91234 56789',
      authProvider: 'whatsapp_otp',
      phoneVerified: true,
    });
    assert.equal(waSync.ok, true);
    assert.equal(waSync.phone, '+919123456789');
    assert.equal(waSync.authProvider, 'whatsapp_otp');
    assert.equal(await isUserBlockedInDb(sb, 'u-wa'), false);
  });

  it('blocked users receive 403 SUSPENDED_ACCOUNT_MESSAGE across WhatsApp OTP, Email verify_email OTP, and /api/auth/sync-role', async () => {
    const { SUSPENDED_ACCOUNT_MESSAGE } = await import('../server/lib/userSync');
    const { requestWhatsappOtp, completeWhatsappOtpAuth } = await import('../server/lib/whatsappOtp');
    const { requestEmailOtp } = await import('../server/lib/emailOtp');
    const { createApp } = await import('../server');

    const sb = createAuthMemorySupabase({
      users: [
        {
          id: 'blocked-1',
          email: 'blocked@craftolearn.in',
          phone: '+919876501234',
          phone_verified: true,
          name: 'Blocked User',
          role: 'customer',
          is_blocked: true,
          data: { isBlocked: true, phone: '+919876501234', phoneVerified: true },
        },
      ],
    });

    const waSendAttempt = await requestWhatsappOtp({
      phone: '98765 01234',
      supabaseOverride: sb,
      secretOverride: 'wa-test-secret',
      sendWorkerFn: async () => {
        throw new Error('Must never call worker for blocked user');
      },
    });
    assert.equal(waSendAttempt.ok, false);
    assert.equal(waSendAttempt.status, 403);
    assert.equal(waSendAttempt.error, SUSPENDED_ACCOUNT_MESSAGE);

    const waAuthAttempt = await completeWhatsappOtpAuth({
      phone: '+919876501234',
      code: '123456',
      supabaseOverride: sb,
      secretOverride: 'wa-test-secret',
    });
    assert.equal(waAuthAttempt.ok, false);
    assert.equal(waAuthAttempt.status, 403);
    assert.equal(waAuthAttempt.error, SUSPENDED_ACCOUNT_MESSAGE);

    const emailVerifyAttempt = await requestEmailOtp({
      supabaseOverride: sb,
      email: 'blocked@craftolearn.in',
      purpose: 'verify_email',
      secretOverride: 'email-test-secret',
      sendEmailFn: async () => {
        throw new Error('Must never call SMTP for blocked user');
      },
    });
    assert.equal(emailVerifyAttempt.ok, false);
    assert.equal(emailVerifyAttempt.status, 403);
    assert.equal(emailVerifyAttempt.error, SUSPENDED_ACCOUNT_MESSAGE);

    // Express route /api/auth/sync-role returns 403 with SUSPENDED_ACCOUNT_MESSAGE
    const app = createApp({
      emailSupabase: sb,
      verifyToken: async () => ({
        uid: 'blocked-1',
        email: 'blocked@craftolearn.in',
        name: 'Blocked User',
      }),
    });
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/sync-role`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake-token',
        },
        body: JSON.stringify({ authProvider: 'email_password' }),
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error, SUSPENDED_ACCOUNT_MESSAGE);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('normalizeWorkerBaseUrl & sendWhatsappOtpViaWorker prevent double slashes and map unreachable/5xx to 503 and timeout to 504', async () => {
    const { normalizeWorkerBaseUrl, sendWhatsappOtpViaWorker } = await import('../server/lib/whatsappOtp');

    assert.equal(normalizeWorkerBaseUrl('https://wa.example.com///'), 'https://wa.example.com');
    assert.equal(normalizeWorkerBaseUrl('http://localhost:8080/'), 'http://localhost:8080');
    assert.equal(normalizeWorkerBaseUrl('ftp://wa.example.com'), null);
    assert.equal(normalizeWorkerBaseUrl('javascript:alert(1)'), null);
    assert.equal(normalizeWorkerBaseUrl(''), null);

    let capturedUrl = '';
    let capturedSecret = '';
    const okRes = await sendWhatsappOtpViaWorker('919876543210', 'Code 123456', {
      workerUrl: 'https://wa.craftolearn.example///',
      workerSecret: 'secret-123',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedSecret = String((init?.headers as Record<string, string>)?.['X-Worker-Secret'] || '');
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.status, 200);
    assert.equal(capturedUrl, 'https://wa.craftolearn.example/send-otp');
    assert.equal(capturedSecret, 'secret-123');

    const unreachableRes = await sendWhatsappOtpViaWorker('919876543210', 'Code 123456', {
      workerUrl: 'https://wa.craftolearn.example',
      workerSecret: 'secret-123',
      fetchImpl: (async () => {
        throw new TypeError('fetch failed');
      }) as typeof fetch,
    });
    assert.equal(unreachableRes.ok, false);
    assert.equal(unreachableRes.status, 503);

    const serverErrRes = await sendWhatsappOtpViaWorker('919876543210', 'Code 123456', {
      workerUrl: 'https://wa.craftolearn.example',
      workerSecret: 'secret-123',
      fetchImpl: (async () => new Response('boom', { status: 502 })) as typeof fetch,
    });
    assert.equal(serverErrRes.ok, false);
    assert.equal(serverErrRes.status, 503);

    const timeoutRes = await sendWhatsappOtpViaWorker('919876543210', 'Code 123456', {
      workerUrl: 'https://wa.craftolearn.example',
      workerSecret: 'secret-123',
      fetchImpl: (async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }) as typeof fetch,
    });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.status, 504);
  });

  it('POST /api/auth/whatsapp-otp/send uses injected worker and storefront helpers block auth redirect loops', async () => {
    const { createApp } = await import('../server');
    const { getSafeNextPath, buildAuthUrl, normalizeIndianMobileInput } = await import('../src/utils/storefront');

    assert.equal(getSafeNextPath('https://evil.com'), null);
    assert.equal(getSafeNextPath('?next=%2F%2Fevil.com'), null);
    assert.equal(getSafeNextPath('?next=%2F%5Cevil.com'), null);
    assert.equal(getSafeNextPath('?next=%2Flogin'), null);
    assert.equal(getSafeNextPath('?next=%2Fsignup'), null);
    assert.equal(getSafeNextPath('?next=%2Fforgot-password'), null);
    assert.equal(getSafeNextPath('?next=%2Freset-password'), null);
    assert.equal(getSafeNextPath('?next=%2Fcheckout'), '/checkout');
    assert.equal(getSafeNextPath('?next=%2Faccount%3Ftab%3Dorders'), '/account?tab=orders');
    assert.equal(
      buildAuthUrl('/login', '/checkout', 'User@Example.com'),
      '/login?next=%2Fcheckout&email=user%40example.com'
    );
    assert.equal(normalizeIndianMobileInput('+91 98765-43210').digits, '9876543210');

    const sb = createAuthMemorySupabase();
    const sentMessages: Array<{ phone: string; message: string }> = [];
    const app = createApp({
      emailSupabase: sb,
      otpSecretOverride: 'wa-route-secret',
      sendWhatsappWorkerFn: async (phone, message) => {
        sentMessages.push({ phone, message });
        return { ok: true, status: 200 };
      },
    });
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/whatsapp-otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '+91 98765 43210' }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.equal(body.phone, '+919876543210');
      assert.equal(sentMessages.length, 1);
      assert.equal(sentMessages[0].phone, '919876543210');
      assert.match(sentMessages[0].message, /\b\d{6}\b/);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('existing email user with phone_verified=true logs into the SAME user.id via generateLink + ephemeral verifyOtp without touching password or auth_provider', async () => {
    const { requestWhatsappOtp, completeWhatsappOtpAuth } = await import('../server/lib/whatsappOtp');

    const sb = createAuthMemorySupabase({
      users: [
        {
          id: 'email-usr-1',
          email: 'founder@craftolearn.in',
          phone: '+919811122233',
          phone_verified: true,
          name: 'Priya',
          role: 'customer',
          auth_provider: 'email_password',
          is_blocked: false,
          last_login_at: '2026-01-01T00:00:00.000Z',
          data: {
            uid: 'email-usr-1',
            email: 'founder@craftolearn.in',
            phone: '+919811122233',
            phoneVerified: true,
            name: 'Priya',
            role: 'customer',
            authProvider: 'email_password',
            isBlocked: false,
          },
        },
      ],
    });
    sb.authUsers.set('email-usr-1', {
      id: 'email-usr-1',
      email: 'founder@craftolearn.in',
      phone: '+919811122233',
      user_metadata: { full_name: 'Priya', auth_provider: 'email_password' },
    });

    let lastOtp = '';
    const sendRes = await requestWhatsappOtp({
      phone: '98111 22233',
      purpose: 'login',
      supabaseOverride: sb,
      secretOverride: 'link-test-secret',
      sendWorkerFn: async (_phone, msg) => {
        const m = msg.match(/\b(\d{6})\b/);
        if (m) lastOtp = m[1];
        return { ok: true, status: 200 };
      },
    });
    assert.equal(sendRes.ok, true);
    assert.match(lastOtp, /^\d{6}$/);

    let verifiedTokenHash = '';
    let passwordLoginCalled = false;
    const fakeAuthClient = () => ({
      auth: {
        verifyOtp: async ({ token_hash, type }: { token_hash: string; type: string }) => {
          verifiedTokenHash = `${type}:${token_hash}`;
          return {
            data: {
              session: { access_token: 'linked-tok', refresh_token: 'linked-ref', expires_at: 9999999999 },
              user: sb.authUsers.get('email-usr-1'),
            },
            error: null,
          };
        },
        signInWithPassword: async () => {
          passwordLoginCalled = true;
          return { data: {}, error: { message: 'Must never call signInWithPassword for linked account' } };
        },
      },
    });

    const verifyRes = await completeWhatsappOtpAuth({
      phone: '+91 98111-22233',
      code: lastOtp,
      supabaseOverride: sb,
      createAuthClientFn: fakeAuthClient,
      secretOverride: 'link-test-secret',
    });

    assert.equal(verifyRes.ok, true);
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data?.linkedExistingAccount, true);
    assert.equal(verifyRes.data?.user.id, 'email-usr-1');
    assert.equal(verifyRes.data?.user.email, 'founder@craftolearn.in');
    assert.equal(verifyRes.data?.access_token, 'linked-tok');
    assert.equal(verifiedTokenHash, 'magiclink:hash-for-founder@craftolearn.in');
    assert.equal(passwordLoginCalled, false);
    assert.equal(sb.authUsers.size, 1, 'Must NEVER create a duplicate Auth user');
    assert.equal(sb.tables.users.length, 1);
    assert.equal(sb.tables.users[0].auth_provider, 'email_password', 'Must preserve original auth_provider');
    assert.notEqual(sb.tables.users[0].last_login_at, '2026-01-01T00:00:00.000Z');
  });

  it('unverified phone on another user does NOT hijack WhatsApp OTP login', async () => {
    const { requestWhatsappOtp, completeWhatsappOtpAuth } = await import('../server/lib/whatsappOtp');

    const sb = createAuthMemorySupabase({
      users: [
        {
          id: 'victim-email-1',
          email: 'victim@craftolearn.in',
          phone: '+919822233344',
          phone_verified: false,
          name: 'Victim',
          role: 'customer',
          auth_provider: 'email_password',
          is_blocked: false,
          data: {
            uid: 'victim-email-1',
            email: 'victim@craftolearn.in',
            phone: '+919822233344',
            phoneVerified: false,
            role: 'customer',
          },
        },
      ],
    });
    sb.authUsers.set('victim-email-1', {
      id: 'victim-email-1',
      email: 'victim@craftolearn.in',
      user_metadata: { full_name: 'Victim' },
    });

    let lastOtp = '';
    await requestWhatsappOtp({
      phone: '9822233344',
      purpose: 'login',
      supabaseOverride: sb,
      secretOverride: 'hijack-test-secret',
      sendWorkerFn: async (_p, msg) => {
        const m = msg.match(/\b(\d{6})\b/);
        if (m) lastOtp = m[1];
        return { ok: true, status: 200 };
      },
    });

    const verifyRes = await completeWhatsappOtpAuth({
      phone: '9822233344',
      code: lastOtp,
      supabaseOverride: sb,
      secretOverride: 'hijack-test-secret',
      createAuthClientFn: () => ({
        auth: {
          verifyOtp: async ({ token_hash }: { token_hash: string }) => {
            const email = token_hash.replace('hash-for-', '');
            const user = Array.from(sb.authUsers.values()).find((u) => u.email === email);
            return {
              data: {
                session: { access_token: 'new-wa-tok', refresh_token: 'new-wa-ref', expires_at: 9999999999 },
                user,
              },
              error: null,
            };
          },
        },
      }),
    });

    assert.equal(verifyRes.ok, true);
    assert.equal(verifyRes.data?.linkedExistingAccount, false);
    assert.notEqual(verifyRes.data?.user.id, 'victim-email-1');
    assert.equal(verifyRes.data?.user.email, 'wa_919822233344@phone.craftolearn.local');
  });

  it('account phone linking returns 409 if already verified on another user, links cleanly on verify, clears stale unverified duplicate, and blocks profile edit forgery', async () => {
    const { createApp } = await import('../server');
    const { sanitizeSelfWritePayload } = await import('../server/lib/storePolicy');

    const sb = createAuthMemorySupabase({
      users: [
        {
          id: 'owner-1',
          email: 'owner@craftolearn.in',
          phone: '+919833344455',
          phone_verified: true,
          name: 'Owner',
          role: 'customer',
          auth_provider: 'email_password',
          data: { phone: '+919833344455', phoneVerified: true, role: 'customer' },
        },
        {
          id: 'caller-1',
          email: 'caller@craftolearn.in',
          phone: null,
          phone_verified: false,
          name: 'Caller',
          role: 'customer',
          auth_provider: 'email_password',
          data: { phoneVerified: false, role: 'customer' },
        },
        {
          id: 'stale-unverified-1',
          email: 'stale@craftolearn.in',
          phone: '+919844455566',
          phone_verified: false,
          name: 'Stale',
          role: 'customer',
          auth_provider: 'email_password',
          data: { phone: '+919844455566', phoneVerified: false, role: 'customer' },
        },
      ],
    });
    sb.authUsers.set('caller-1', {
      id: 'caller-1',
      email: 'caller@craftolearn.in',
      user_metadata: { full_name: 'Caller', auth_provider: 'email_password' },
    });

    // Defense-in-depth: plain profile edit cannot forge phoneVerified=true or overwrite verified phone
    const forgedUnverified = sanitizeSelfWritePayload(
      'users',
      'caller-1',
      { name: 'Caller', phone: '+919833344455', phoneVerified: true, phone_verified: true },
      sb.tables.users.find((u) => u.id === 'caller-1'),
      { uid: 'caller-1', email: 'caller@craftolearn.in', role: 'customer' },
      false
    );
    assert.equal(forgedUnverified.phoneVerified, false);
    assert.equal('phone_verified' in forgedUnverified, false);

    const overwrittenVerified = sanitizeSelfWritePayload(
      'users',
      'owner-1',
      { name: 'Owner Renamed', phone: '+919999999999', phoneVerified: false },
      sb.tables.users.find((u) => u.id === 'owner-1'),
      { uid: 'owner-1', email: 'owner@craftolearn.in', role: 'customer' },
      false
    );
    assert.equal(overwrittenVerified.phone, '+919833344455');
    assert.equal(overwrittenVerified.phoneVerified, true);

    let lastOtp = '';
    const app = createApp({
      emailSupabase: sb,
      otpSecretOverride: 'acct-link-secret',
      verifyToken: async () => ({
        uid: 'caller-1',
        email: 'caller@craftolearn.in',
        name: 'Caller',
        role: 'customer',
      }),
      sendWhatsappWorkerFn: async (_p, msg) => {
        const m = msg.match(/\b(\d{6})\b/);
        if (m) lastOtp = m[1];
        return { ok: true, status: 200 };
      },
    });
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;
    try {
      // 409 when trying to link a phone already verified on owner-1
      const conflictRes = await fetch(`${base}/api/account/phone/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
        body: JSON.stringify({ phone: '9833344455' }),
      });
      assert.equal(conflictRes.status, 409);

      // Allowed for phone only held unverified by stale-unverified-1
      const okSend = await fetch(`${base}/api/account/phone/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
        body: JSON.stringify({ phone: '98444 55566' }),
      });
      assert.equal(okSend.status, 200);
      assert.match(lastOtp, /^\d{6}$/);

      const okVerify = await fetch(`${base}/api/account/phone/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
        body: JSON.stringify({ phone: '+91 98444 55566', code: lastOtp }),
      });
      assert.equal(okVerify.status, 200);
      const body = await okVerify.json();
      assert.equal(body.ok, true);
      assert.equal(body.phone, '+919844455566');
      assert.equal(body.phoneVerified, true);

      const callerRow = sb.tables.users.find((u) => u.id === 'caller-1')!;
      assert.equal(callerRow.phone, '+919844455566');
      assert.equal(callerRow.phone_verified, true);
      assert.equal(callerRow.auth_provider, 'email_password', 'Must preserve original auth_provider');

      const staleRow = sb.tables.users.find((u) => u.id === 'stale-unverified-1')!;
      assert.equal(staleRow.phone, null, 'Must clear stale unverified duplicate');
      assert.equal(sb.authUsers.get('caller-1')?.user_metadata?.phone, '+919844455566');
      assert.equal(sb.authUsers.get('caller-1')?.user_metadata?.phone_verified, true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Mobile Bootstrap App-Update/Banners & Production SEO Engine', () => {
  it('merges site_content mobile_app_release override, sanitizes unsafe URLs, and returns sorted active banners with absolute https URLs', async () => {
    const prevKey = process.env.MOBILE_APP_API_KEY;
    const prevMin = process.env.MOBILE_MIN_VERSION_CODE;
    const prevLatest = process.env.MOBILE_LATEST_VERSION_CODE;
    const prevName = process.env.MOBILE_LATEST_VERSION_NAME;
    const prevApk = process.env.MOBILE_APK_URL;
    const prevNotes = process.env.MOBILE_RELEASE_NOTES;

    process.env.MOBILE_APP_API_KEY = 'test-bootstrap-key-123';
    process.env.MOBILE_MIN_VERSION_CODE = '3';
    process.env.MOBILE_LATEST_VERSION_CODE = '9';
    process.env.MOBILE_LATEST_VERSION_NAME = '6.1.0';
    process.env.MOBILE_APK_URL = 'https://www.craftolearn.in/downloads/craftolearn-6.1.0.apk';
    process.env.MOBILE_RELEASE_NOTES = 'Fallback env release notes';

    const expressMod = await import('express');
    const { createMobileRouter } = await import('../server/lib/mobileRouter');

    const app = expressMod.default();
    app.use(expressMod.default.json());
    app.use(
      '/api/mobile',
      createMobileRouter(undefined, {
        bootstrapFetcher: async () => ({
          categories: [{ id: 'cat-1', name: 'Arduino Kits' }],
          siteContentRows: [
            {
              id: 'mobile_app_release',
              data: {
                minVersionCode: 4,
                latestVersionCode: 12,
                latestVersionName: '6.4.0',
                apkUrl: 'https://www.craftolearn.in/downloads/craftolearn-6.4.0.apk',
                releaseNotes: 'Override from Admin site_content',
              },
            },
            {
              id: 'hero_banners',
              data: {
                items: [
                  {
                    id: 'b-second',
                    title: 'Second Banner',
                    imageUrl: 'https://www.craftolearn.in/brand/og-cover.png',
                    ctaText: 'Shop Parts',
                    ctaLink: '/parts',
                    displayOrder: 2,
                    active: true,
                  },
                  {
                    id: 'b-inactive',
                    title: 'Inactive Banner',
                    imageUrl: '/brand/logo-mark.png',
                    displayOrder: 0,
                    active: false,
                  },
                  {
                    id: 'b-xss',
                    title: 'Bad Image Banner',
                    imageUrl: 'javascript:alert(1)',
                    displayOrder: 1,
                    active: true,
                  },
                  {
                    id: 'b-first',
                    title: 'First Banner',
                    imageUrl: '/brand/og-cover.png',
                    ctaText: 'Explore Kits',
                    ctaLink: '/kits',
                    displayOrder: 1,
                    isActive: true,
                  },
                ],
              },
            },
          ],
        }),
      })
    );

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/mobile/bootstrap`, {
        headers: { 'X-App-Key': 'test-bootstrap-key-123' },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);

      // Flat camelCase override fields
      assert.equal(body.data.minVersionCode, 4);
      assert.equal(body.data.latestVersionCode, 12);
      assert.equal(body.data.latestVersionName, '6.4.0');
      assert.equal(body.data.apkUrl, 'https://www.craftolearn.in/downloads/craftolearn-6.4.0.apk');
      assert.equal(body.data.releaseNotes, 'Override from Admin site_content');

      // Nested update object mirrors flat fields
      assert.deepEqual(body.data.update, {
        minVersionCode: 4,
        latestVersionCode: 12,
        latestVersionName: '6.4.0',
        apkUrl: 'https://www.craftolearn.in/downloads/craftolearn-6.4.0.apk',
        releaseNotes: 'Override from Admin site_content',
      });

      // Normalized active sorted banners with absolute https URLs (no inactive / no javascript:)
      assert.equal(body.data.banners.length, 2);
      assert.equal(body.data.banners[0].id, 'b-first');
      assert.equal(body.data.banners[0].imageUrl, 'https://www.craftolearn.in/brand/og-cover.png');
      assert.equal(body.data.banners[0].ctaLink, '/kits');
      assert.equal(body.data.banners[1].id, 'b-second');
      assert.equal(body.data.heroBanners.length, 2);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      if (prevMin === undefined) delete process.env.MOBILE_MIN_VERSION_CODE;
      else process.env.MOBILE_MIN_VERSION_CODE = prevMin;
      if (prevLatest === undefined) delete process.env.MOBILE_LATEST_VERSION_CODE;
      else process.env.MOBILE_LATEST_VERSION_CODE = prevLatest;
      if (prevName === undefined) delete process.env.MOBILE_LATEST_VERSION_NAME;
      else process.env.MOBILE_LATEST_VERSION_NAME = prevName;
      if (prevApk === undefined) delete process.env.MOBILE_APK_URL;
      else process.env.MOBILE_APK_URL = prevApk;
      if (prevNotes === undefined) delete process.env.MOBILE_RELEASE_NOTES;
      else process.env.MOBILE_RELEASE_NOTES = prevNotes;
    }
  });

  it('falls back to env vars on /api/mobile/bootstrap and rejects javascript: override APK URL', async () => {
    const prevKey = process.env.MOBILE_APP_API_KEY;
    const prevMin = process.env.MOBILE_MIN_VERSION_CODE;
    const prevLatest = process.env.MOBILE_LATEST_VERSION_CODE;
    const prevName = process.env.MOBILE_LATEST_VERSION_NAME;
    const prevApk = process.env.MOBILE_APK_URL;

    process.env.MOBILE_APP_API_KEY = 'test-bootstrap-fallback-key';
    process.env.MOBILE_MIN_VERSION_CODE = '2';
    process.env.MOBILE_LATEST_VERSION_CODE = '10';
    process.env.MOBILE_LATEST_VERSION_NAME = '6.2.0';
    process.env.MOBILE_APK_URL = 'https://www.craftolearn.in/downloads/craftolearn-6.2.0.apk';

    const expressMod = await import('express');
    const { createMobileRouter } = await import('../server/lib/mobileRouter');
    const app = expressMod.default();
    app.use(
      '/api/mobile',
      createMobileRouter(undefined, {
        bootstrapFetcher: async () => ({
          categories: [],
          siteContentRows: [
            {
              id: 'mobile_app_release',
              data: { apkUrl: 'javascript:alert(1)' },
            },
          ],
        }),
      })
    );

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/mobile/bootstrap`, {
        headers: { 'X-App-Key': 'test-bootstrap-fallback-key' },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.minVersionCode, 2);
      assert.equal(body.data.latestVersionCode, 10);
      assert.equal(body.data.latestVersionName, '6.2.0');
      assert.equal(body.data.apkUrl, 'https://www.craftolearn.in/downloads/craftolearn-6.2.0.apk');
      assert.equal(body.data.update.apkUrl, 'https://www.craftolearn.in/downloads/craftolearn-6.2.0.apk');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      if (prevMin === undefined) delete process.env.MOBILE_MIN_VERSION_CODE;
      else process.env.MOBILE_MIN_VERSION_CODE = prevMin;
      if (prevLatest === undefined) delete process.env.MOBILE_LATEST_VERSION_CODE;
      else process.env.MOBILE_LATEST_VERSION_CODE = prevLatest;
      if (prevName === undefined) delete process.env.MOBILE_LATEST_VERSION_NAME;
      else process.env.MOBILE_LATEST_VERSION_NAME = prevName;
      if (prevApk === undefined) delete process.env.MOBILE_APK_URL;
      else process.env.MOBILE_APK_URL = prevApk;
    }
  });

  it('serves SSR Product JSON-LD (no fake ratings, escaped script), UUID 301, 404 noindex, / ItemList, /faq FAQPage, sitemap.xml & robots.txt', async () => {
    const { createApp } = await import('../server');
    const legacyUuid = '11111111-2222-4333-8444-555555555555';
    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: legacyUuid,
            slug: 'esp32-smart-farm-kit',
            name: 'ESP32 Smart Farm Kit </script><script>evil()',
            description: 'Complete ESP32 soil moisture and auto-watering IoT kit.',
            productType: 'kit',
            price: 1499,
            stock: 5,
            image: '/brand/og-cover.png',
            updatedAt: '2026-12-20T00:00:00.000Z',
          },
        ],
        projects: [
          {
            id: 'proj-1',
            slug: 'esp32-smart-farm-kit',
            title: 'ESP32 Smart Farm Guide',
            shortDescription: 'Wire soil sensor and relay safely.',
            updatedAt: '2026-12-21T00:00:00.000Z',
          },
        ],
      }),
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // Homepage includes Organization (email + Origlena + IN), WebSite SearchAction, and ItemList
      const homeRes = await fetch(`${baseUrl}/`);
      assert.equal(homeRes.status, 200);
      const homeHtml = await homeRes.text();
      assert.ok(homeHtml.includes('"@type":"OnlineStore"'));
      assert.ok(homeHtml.includes('craftolearn@gmail.com'));
      assert.ok(homeHtml.includes('Origlena'));
      assert.ok(homeHtml.includes('"@type":"SearchAction"'));
      assert.ok(homeHtml.includes('"@type":"ItemList"'));

      // /faq includes FAQPage schema
      const faqRes = await fetch(`${baseUrl}/faq`);
      assert.equal(faqRes.status, 200);
      const faqHtml = await faqRes.text();
      assert.ok(faqHtml.includes('"@type":"FAQPage"'));

      // Product page injects price, INR, shippingDetails, return policy, escapes </script, no fake aggregateRating
      const prodRes = await fetch(`${baseUrl}/product/esp32-smart-farm-kit`);
      assert.equal(prodRes.status, 200);
      const prodHtml = await prodRes.text();
      assert.ok(prodHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/product/esp32-smart-farm-kit" />'));
      assert.ok(prodHtml.includes('1,499'));
      assert.ok(prodHtml.includes('"priceCurrency":"INR"'));
      assert.ok(prodHtml.includes('"OfferShippingDetails"'));
      assert.ok(prodHtml.includes('"MerchantReturnPolicy"'));
      assert.ok(prodHtml.includes('\\u003c/script>'));
      assert.ok(!prodHtml.includes('<script>evil()'));
      assert.ok(!prodHtml.includes('aggregateRating'));

      // Legacy UUID redirects 301 to clean SEO slug
      const redirectRes = await fetch(`${baseUrl}/product/${legacyUuid}`, { redirect: 'manual' });
      assert.equal(redirectRes.status, 301);
      assert.equal(redirectRes.headers.get('location'), '/product/esp32-smart-farm-kit');

      // Missing product returns 404 with noindex
      const notFoundRes = await fetch(`${baseUrl}/product/nonexistent-kit-slug`);
      assert.equal(notFoundRes.status, 404);
      const notFoundHtml = await notFoundRes.text();
      assert.ok(notFoundHtml.includes('noindex, nofollow'));

      // sitemap.xml
      const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      assert.equal(
        sitemapRes.headers.get('cache-control'),
        'public, s-maxage=3600, stale-while-revalidate=86400'
      );
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/product/esp32-smart-farm-kit'));
      assert.ok(sitemapXml.includes('2026-12-20'));

      // robots.txt
      const robotsRes = await fetch(`${baseUrl}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      const robotsTxt = await robotsRes.text();
      for (const disallowed of [
        '/admin',
        '/account',
        '/cart',
        '/checkout',
        '/pay',
        '/orders',
        '/order-confirmation',
        '/login',
        '/signup',
        '/api/',
      ]) {
        assert.ok(robotsTxt.includes(`Disallow: ${disallowed}`), `Missing Disallow: ${disallowed}`);
      }
      assert.ok(robotsTxt.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('enforces V7.3 GSC recovery: 301 legacy/trailing-slash redirects, staging X-Robots-Tag, unknown cat 404, empty cat noindex,follow + sitemap exclusion, rich fallback HTML, Merchant XML identifier_exists=no, and IndexNow key txt', async () => {
    const prevKey = process.env.INDEXNOW_KEY;
    process.env.INDEXNOW_KEY = 'cl-indexnow-test-key-2026';

    const { createApp } = await import('../server');
    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'kit-1',
            slug: 'esp32-smart-farm-kit',
            name: 'ESP32 Smart Farm Kit',
            description: 'Complete ESP32 soil moisture and auto-watering IoT kit.',
            category: 'ESP32 IoT',
            productType: 'kit',
            price: 1499,
            stock: 5,
            image: '/brand/og-cover.png',
            updatedAt: '2026-12-20T00:00:00.000Z',
            boxContents: ['ESP32 DevKit v1', 'Soil Moisture Sensor', '5V Relay Module'],
            specs: [{ label: 'Voltage', value: '5V DC' }],
            idealFor: 'Engineering mini-projects and school science fairs',
          },
        ],
        projects: [],
      }),
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. 301 redirects for legacy/singular routes and trailing slashes
      const redirects: Array<[string, string]> = [
        ['/product', '/shop'],
        ['/products', '/shop'],
        ['/kit', '/kits'],
        ['/part', '/parts'],
        ['/components', '/parts'],
        ['/guide', '/guides'],
        ['/kits/', '/kits'],
      ];
      for (const [fromPath, expectedTo] of redirects) {
        const res = await fetch(`${baseUrl}${fromPath}`, { redirect: 'manual' });
        assert.equal(res.status, 301, `Expected 301 for ${fromPath}`);
        assert.equal(res.headers.get('location'), expectedTo, `Expected Location ${expectedTo} for ${fromPath}`);
      }

      // 2. Staging host receives X-Robots-Tag: noindex, nofollow
      const http = await import('node:http');
      const stagingHeader = await new Promise<string | undefined>((resolve, reject) => {
        const req = http.request(
          { hostname: '127.0.0.1', port, path: '/', headers: { Host: 'unrealproject.vercel.app' } },
          (res) => {
            res.resume();
            resolve(String(res.headers['x-robots-tag'] || ''));
          }
        );
        req.on('error', reject);
        req.end();
      });
      assert.equal(stagingHeader, 'noindex, nofollow');

      // 3. Unknown category returns HTTP 404 + noindex, nofollow (no soft-404)
      const unknownCatRes = await fetch(`${baseUrl}/kits/unknown-category-xyz`);
      assert.equal(unknownCatRes.status, 404);
      const unknownCatHtml = await unknownCatRes.text();
      assert.ok(unknownCatHtml.includes('noindex, nofollow'));

      // 4. Empty known sub-category (/parts/sensors has 0 parts) returns 200 noindex, follow and NO unrelated clone products
      const emptyCatRes = await fetch(`${baseUrl}/parts/sensors`);
      assert.equal(emptyCatRes.status, 200);
      const emptyCatHtml = await emptyCatRes.text();
      assert.ok(emptyCatHtml.includes('content="noindex, follow"'));
      assert.ok(!emptyCatHtml.includes('ESP32 Smart Farm Kit'));

      // 5. Non-empty sub-category (/kits/esp32-iot) is indexable and contains matching kit
      const activeCatRes = await fetch(`${baseUrl}/kits/esp32-iot`);
      assert.equal(activeCatRes.status, 200);
      const activeCatHtml = await activeCatRes.text();
      assert.ok(activeCatHtml.includes('index, follow'));
      assert.ok(activeCatHtml.includes('ESP32 Smart Farm Kit'));
      assert.ok(activeCatHtml.includes('data-seo-jsonld="server"'));

      // 6. V7.4: /guides hub is always indexable because the 4 original comparison guides always exist
      const guidesRes = await fetch(`${baseUrl}/guides`);
      assert.equal(guidesRes.status, 200);
      const guidesHtml = await guidesRes.text();
      assert.ok(guidesHtml.includes('index, follow'));
      assert.ok(guidesHtml.includes('arduino-uno-vs-esp32-which-kit-to-buy'));

      // 7. Rich product SSR fallback HTML includes boxContents, specs table, idealFor, and data-seo-jsonld="server"
      const prodRes = await fetch(`${baseUrl}/product/esp32-smart-farm-kit`);
      assert.equal(prodRes.status, 200);
      const prodHtml = await prodRes.text();
      assert.ok(prodHtml.includes('data-seo-jsonld="server"'));
      assert.ok(prodHtml.includes('ESP32 DevKit v1'));
      assert.ok(prodHtml.includes('<td>5V DC</td>'));
      assert.ok(prodHtml.includes('Engineering mini-projects and school science fairs'));

      // 8. Sitemap excludes empty categories, includes active /kits/esp32-iot & /guides + comparison guides with static <lastmod>, omits fake static <lastmod>
      const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/kits/esp32-iot'));
      assert.ok(!sitemapXml.includes('https://www.craftolearn.in/parts/sensors'));
      assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/guides</loc>'));
      assert.ok(sitemapXml.includes('<lastmod>2026-12-30</lastmod>'));
      assert.ok(sitemapXml.includes('<lastmod>2026-12-20</lastmod>'));
      const homeBlockMatch = sitemapXml.match(/<url>\s*<loc>https:\/\/www\.craftolearn\.in\/<\/loc>[\s\S]*?<\/url>/);
      assert.ok(homeBlockMatch && !homeBlockMatch[0].includes('<lastmod>'), 'Static homepage entry must not fabricate <lastmod>');

      // 9. Google Merchant XML emits identifier_exists=no when no real GTIN/MPN exists and uses INR
      const feedRes = await fetch(`${baseUrl}/api/feeds/google-merchant.xml`);
      assert.equal(feedRes.status, 200);
      const feedXml = await feedRes.text();
      assert.ok(feedXml.includes('<g:brand>CraftoLearn</g:brand>'));
      assert.ok(feedXml.includes('<g:price>1499.00 INR</g:price>'));
      assert.ok(feedXml.includes('<g:identifier_exists>no</g:identifier_exists>'));
      assert.ok(!feedXml.includes('<g:mpn>'));
      assert.ok(feedXml.includes('<g:price>0.00 INR</g:price>'));

      // 10. llms.txt includes brand variations & Origlena
      const llmsRes = await fetch(`${baseUrl}/llms.txt`);
      assert.equal(llmsRes.status, 200);
      const llms = await llmsRes.text();
      for (const brandTerm of ['CraftoLearn', 'Crafto Learn', 'Crafto', 'Origlena']) {
        assert.ok(llms.includes(brandTerm), `llms.txt missing ${brandTerm}`);
      }

      // 11. IndexNow key verification endpoint serves key when configured
      const indexNowRes = await fetch(`${baseUrl}/cl-indexnow-test-key-2026.txt`);
      assert.equal(indexNowRes.status, 200);
      assert.equal(await indexNowRes.text(), 'cl-indexnow-test-key-2026');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prevKey === undefined) delete process.env.INDEXNOW_KEY;
      else process.env.INDEXNOW_KEY = prevKey;
    }
  });

  it('enforces V7.4 Authority SEO: 4 comparison guides SSR tables & JSON-LD, OnlineStore policy schema, VideoObject rules, llms.txt, auditProductSeo, and LiteYouTubeEmbed facade', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { createApp } = await import('../server');
    const { SEO_COMPARISON_GUIDES } = await import('../src/config/seoComparisonGuides');
    const { STORE_RETURN_POLICY, STORE_SHIPPING_POLICY } = await import('../src/utils/shipping');
    const { auditProductSeo } = await import('../server/lib/seoAudit');

    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'kit-esp32-video',
            slug: 'esp32-iot-weather-kit',
            name: 'ESP32 IoT Weather Station Kit',
            description: 'Complete ESP32 weather monitoring kit with OLED display and DHT22 sensor.',
            category: 'ESP32 IoT',
            productType: 'kit',
            price: 1299,
            stock: 4,
            image: 'https://www.craftolearn.in/brand/og-cover.png',
            updatedAt: '2026-12-25T00:00:00.000Z',
            videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            videoUploadDate: '2026-12-25T00:00:00.000Z',
          },
          {
            id: 'kit-no-video',
            slug: 'arduino-uno-starter-kit',
            name: 'Arduino Uno Starter Kit',
            description: 'Beginner Arduino Uno starter kit with breadboard, LEDs, ultrasonic sensor, and jumper wires.',
            category: 'Arduino',
            productType: 'kit',
            price: 899,
            stock: 6,
            image: 'https://www.craftolearn.in/brand/og-cover.png',
            updatedAt: '2026-12-22T00:00:00.000Z',
          },
        ],
        projects: [],
      }),
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. All 6 comparison/build guide URLs return HTTP 200, canonical, Article/TechArticle + FAQPage JSON-LD, <h1> and <table> in #root
      assert.equal(SEO_COMPARISON_GUIDES.length, 6);
      for (const guide of SEO_COMPARISON_GUIDES) {
        const res = await fetch(`${baseUrl}${guide.path}`);
        assert.equal(res.status, 200, `Expected 200 for ${guide.path}`);
        const html = await res.text();
        assert.ok(
          html.includes(`<link rel="canonical" href="https://www.craftolearn.in${guide.path}" />`),
          `Missing canonical on ${guide.path}`
        );
        assert.ok(
          html.includes(`"@type":"${guide.schemaType}"`),
          `Missing ${guide.schemaType} JSON-LD on ${guide.path}`
        );
        assert.ok(html.includes('"@type":"FAQPage"'), `Missing FAQPage JSON-LD on ${guide.path}`);
        assert.ok(html.includes('<h1>'), `Missing SSR <h1> on ${guide.path}`);
        assert.ok(html.includes('<table>'), `Missing SSR <table> on ${guide.path}`);
        assert.ok(html.includes('<thead>'), `Missing SSR <thead> on ${guide.path}`);
        assert.ok(html.includes('<tbody>'), `Missing SSR <tbody> on ${guide.path}`);
      }

      // Dynamic live-product link appears inside Arduino vs ESP32 guide SSR HTML
      const compHtml = await (await fetch(`${baseUrl}/guides/arduino-uno-vs-esp32-which-kit-to-buy`)).text();
      assert.ok(compHtml.includes('/product/esp32-iot-weather-kit'));
      assert.ok(compHtml.includes('/product/arduino-uno-starter-kit'));
      assert.ok(compHtml.includes('Honest Limitations'));

      // Plant watering guide includes Viva Q&A and honest limitations
      const plantGuideHtml = await (await fetch(`${baseUrl}/guides/smart-auto-plant-watering-science-exhibition-guide`)).text();
      assert.ok(plantGuideHtml.includes('Viva Questions'));
      assert.ok(plantGuideHtml.includes('Honest Limitations'));
      assert.ok(plantGuideHtml.includes('closed-loop feedback system'));

      // Parking guide includes formula and honest limitations
      const parkingGuideHtml = await (await fetch(`${baseUrl}/guides/ultrasonic-parking-assistant-guide-arduino-uno`)).text();
      assert.ok(parkingGuideHtml.includes('0.0343'));
      assert.ok(parkingGuideHtml.includes('Honest Limitations'));

      // Product SSR HTML includes product → guide links; category SSR HTML includes category → guide links
      const prodHtml = await (await fetch(`${baseUrl}/product/arduino-uno-starter-kit`)).text();
      assert.ok(prodHtml.includes('/guides/arduino-uno-vs-esp32-which-kit-to-buy'));
      const catHtml = await (await fetch(`${baseUrl}/kits/arduino`)).text();
      assert.ok(catHtml.includes('/guides/arduino-uno-vs-esp32-which-kit-to-buy'));

      // 2. Sitemap contains all 4 guides with static updatedDate <lastmod>, excludes 0-product /parts/sensors, zero staging domains
      const sitemapXml = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
      for (const guide of SEO_COMPARISON_GUIDES) {
        assert.ok(sitemapXml.includes(`https://www.craftolearn.in${guide.path}`));
        assert.ok(sitemapXml.includes(`<lastmod>${guide.updatedDate}</lastmod>`));
      }
      assert.ok(!sitemapXml.includes('https://www.craftolearn.in/parts/sensors'));
      assert.ok(!sitemapXml.includes('unrealproject.vercel.app'));

      // 3. llms.txt lists all 4 comparison guide URLs
      const llmsTxt = await (await fetch(`${baseUrl}/llms.txt`)).text();
      for (const guide of SEO_COMPARISON_GUIDES) {
        assert.ok(llmsTxt.includes(`https://www.craftolearn.in${guide.path}`), `llms.txt missing ${guide.path}`);
      }

      // 4. / and /about emit OnlineStore entity with ShippingService & MerchantReturnPolicy matching shared constants
      for (const route of ['/', '/about']) {
        const html = await (await fetch(`${baseUrl}${route}`)).text();
        assert.ok(html.includes('"@type":"OnlineStore"'), `Missing OnlineStore on ${route}`);
        assert.ok(html.includes('"@type":"ShippingService"'), `Missing ShippingService on ${route}`);
        assert.ok(html.includes('"@type":"MerchantReturnPolicy"'), `Missing MerchantReturnPolicy on ${route}`);
        assert.ok(html.includes(`"value":${STORE_SHIPPING_POLICY.standardShippingFee}`), `Missing shipping fee constant on ${route}`);
        assert.ok(html.includes(`"merchantReturnDays":${STORE_RETURN_POLICY.merchantReturnDays}`), `Missing return days constant on ${route}`);
      }

      // 5. Product with valid demoVideoUrl emits Product.category, VideoObject with creator & zero interactionStatistic, no fake aggregateRating
      const videoProdHtml = await (await fetch(`${baseUrl}/product/esp32-iot-weather-kit`)).text();
      assert.ok(videoProdHtml.includes('"category":"Electronics > DIY STEM Project Kits"'));
      assert.ok(videoProdHtml.includes('"@type":"VideoObject"'));
      assert.ok(videoProdHtml.includes('"embedUrl":"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"'));
      assert.ok(videoProdHtml.includes('"uploadDate":"2026-12-25"'));
      assert.ok(videoProdHtml.includes('"creator":{"@type":"Organization","name":"CraftoLearn","url":"https://www.craftolearn.in"}'));
      assert.ok(!videoProdHtml.includes('interactionStatistic'));
      assert.ok(!videoProdHtml.includes('aggregateRating'));

      // Product without video URL omits VideoObject completely
      const noVideoProdHtml = await (await fetch(`${baseUrl}/product/arduino-uno-starter-kit`)).text();
      assert.ok(!noVideoProdHtml.includes('"@type":"VideoObject"'));

      // 6. Pure auditProductSeo flags issues and passes complete product
      const badAudit = auditProductSeo({
        slug: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Mystery Box',
        description: 'Short description.',
        thumbnail: '',
        demoVideoUrl: 'https://example.com/not-youtube',
        productType: 'kit',
      });
      assert.equal(badAudit.passed, false);
      const badCodes = new Set(badAudit.findings.map((f) => f.code));
      assert.ok(badCodes.has('INVALID_OR_UUID_SLUG'));
      assert.ok(badCodes.has('THIN_DESCRIPTION'));
      assert.ok(badCodes.has('MISSING_IMAGE'));
      assert.ok(badCodes.has('INVALID_VIDEO_URL'));

      const longDesc = new Array(270).fill('arduino').join(' ');
      const goodAudit = auditProductSeo({
        slug: 'arduino-uno-starter-kit',
        name: 'Arduino Uno Starter Kit',
        shortDescription: 'Complete Arduino Uno kit for beginners in India.',
        description: longDesc,
        category: 'Arduino',
        productType: 'kit',
        thumbnail: 'https://www.craftolearn.in/brand/og-cover.png',
        boxContents: ['Arduino Uno', 'Breadboard'],
        specs: [{ label: 'Voltage', value: '5V' }],
        faqs: [{ question: 'Is code included?', answer: 'Yes.' }],
        demoVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      });
      assert.equal(goodAudit.passed, true);
      assert.equal(goodAudit.score, 100);
      assert.equal(goodAudit.hasValidVideoUrl, true);

      // 7. Static check confirming LiteYouTubeEmbed gates <iframe> strictly behind activated click state
      const facadeSrc = fs.readFileSync(
        path.join(process.cwd(), 'src', 'components', 'LiteYouTubeEmbed.tsx'),
        'utf-8'
      );
      assert.ok(facadeSrc.includes('useState(false)'));
      assert.ok(facadeSrc.includes('activated ?'));
      assert.ok(facadeSrc.includes('youtube-nocookie.com/embed/'));
      assert.ok(facadeSrc.includes('<button'));
      assert.ok(facadeSrc.includes('<img'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('WhatsApp onboarding helpers: isProfileComplete, isSyntheticUserName, and completeUserProfile validation & fallback', async () => {
    const { isProfileComplete, isSyntheticUserName, completeUserProfile } = await import(
      '../server/lib/userSync'
    );
    const { SITE_CAPABILITY_VERSION } = await import('../server/lib/agentCapabilityManifest');

    assert.equal(SITE_CAPABILITY_VERSION, 'v9.4');
    assert.equal(isSyntheticUserName('Learner 3210'), true);
    assert.equal(isSyntheticUserName('Student'), true);
    assert.equal(isSyntheticUserName('Maker'), true);
    assert.equal(isSyntheticUserName('wa_919876543210'), true);
    assert.equal(isSyntheticUserName('+919876543210'), true);
    assert.equal(isSyntheticUserName('Rohan Sharma'), false);

    // Brand-new WhatsApp account is incomplete
    assert.equal(
      isProfileComplete({
        id: 'wa-1',
        email: 'wa_919876543210@phone.craftolearn.local',
        name: 'Learner 3210',
        auth_provider: 'whatsapp_otp',
      }),
      false
    );

    // Existing verified Email account linked to WhatsApp stays complete
    assert.equal(
      isProfileComplete({
        id: 'email-1',
        email: 'rohan@example.com',
        name: 'Rohan',
        auth_provider: 'email_password',
        phone_verified: true,
      }),
      true
    );

    // Mock DB supporting missing-column fallback, blocked check, and duplicate email check
    const usersStore = new Map<string, any>([
      [
        'wa-user-1',
        {
          id: 'wa-user-1',
          email: 'wa_919876543210@phone.craftolearn.local',
          name: 'Learner 3210',
          phone: '+919876543210',
          phone_verified: true,
          auth_provider: 'whatsapp_otp',
          role: 'customer',
          is_blocked: false,
          data: { phoneVerified: true, authProvider: 'whatsapp_otp' },
        },
      ],
      [
        'other-user',
        {
          id: 'other-user',
          email: 'taken@example.com',
          name: 'Other',
          role: 'customer',
          is_blocked: false,
          data: { email: 'taken@example.com' },
        },
      ],
      [
        'blocked-user',
        {
          id: 'blocked-user',
          email: 'wa_919111111111@phone.craftolearn.local',
          name: 'Learner 1111',
          auth_provider: 'whatsapp_otp',
          role: 'customer',
          is_blocked: true,
          data: { isBlocked: true },
        },
      ],
    ]);

    const makeUsersMock = (simulateMissingColumns = false) => ({
      auth: {
        admin: {
          updateUserById: async () => ({ data: {}, error: null }),
        },
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return { upsert: async () => ({ data: null, error: null }) };
        }
        return {
          select: () => {
            const filters: Array<(row: any) => boolean> = [];
            const q: any = {
              eq: (col: string, val: any) => {
                filters.push((r) => r?.[col] === val);
                return q;
              },
              or: (expr: string) => {
                const emailMatch = expr.match(/contactEmail\.eq\.([^,]+)/);
                const e = emailMatch?.[1];
                filters.push((r) => e && (r?.data?.contactEmail === e || r?.data?.email === e));
                return q;
              },
              limit: async () => ({
                data: Array.from(usersStore.values()).filter((r) => filters.every((f) => f(r))),
                error: null,
              }),
              maybeSingle: async () => ({
                data: Array.from(usersStore.values()).find((r) => filters.every((f) => f(r))) || null,
                error: null,
              }),
            };
            return q;
          },
          upsert: async (payload: any) => {
            if (simulateMissingColumns && 'education_level' in payload) {
              return {
                data: null,
                error: { code: '42703', message: 'column "education_level" does not exist' },
              };
            }
            usersStore.set(payload.id, { ...(usersStore.get(payload.id) || {}), ...payload });
            return { data: payload, error: null };
          },
        };
      },
    });

    const mockDb = makeUsersMock(true);

    // 403 blocked user
    const blockedRes = await completeUserProfile({
      supabaseOverride: mockDb,
      userId: 'blocked-user',
      input: { fullName: 'Blocked Maker', educationLevel: 'Class 9-10' },
    });
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.status, 403);

    // 400 missing required fields / synthetic name
    const missingRes = await completeUserProfile({
      supabaseOverride: mockDb,
      userId: 'wa-user-1',
      input: { fullName: 'Learner 3210', educationLevel: '' },
    });
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.status, 400);

    // 409 duplicate contact email
    const dupRes = await completeUserProfile({
      supabaseOverride: mockDb,
      userId: 'wa-user-1',
      input: {
        fullName: 'Ananya Sen',
        educationLevel: 'Class 11-12',
        contactEmail: 'taken@example.com',
      },
    });
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.status, 409);

    // 200 happy path with JSONB fallback & preserved auth_provider/login email
    const okRes = await completeUserProfile({
      supabaseOverride: mockDb,
      userId: 'wa-user-1',
      authEmail: 'wa_919876543210@phone.craftolearn.local',
      input: {
        fullName: 'Ananya Sen',
        educationLevel: 'Class 11-12',
        institution: 'St. Xavier School',
        stemFocus: ['Arduino', 'Robotics'],
        city: 'Kolkata',
        state: 'West Bengal',
        contactEmail: 'ananya.new@example.com',
      },
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data?.user.profileCompleted, true);
    assert.equal(okRes.data?.user.needsProfileCompletion, false);
    assert.equal(okRes.data?.user.fullName, 'Ananya Sen');
    assert.equal(okRes.data?.user.educationLevel, 'Class 11-12');
    assert.equal(okRes.data?.user.authProvider, 'whatsapp_otp');
    assert.equal(okRes.data?.user.email, 'wa_919876543210@phone.craftolearn.local');
    assert.equal(okRes.data?.user.contactEmail, 'ananya.new@example.com');
  });

  it('Mobile API: /auth/complete-profile, /feedback/me, and POST /feedback enforce auth and 1-review-per-account', async () => {
    const expressMod = await import('express');
    const express = expressMod.default;
    const { createMobileRouter } = await import('../server/lib/mobileRouter');

    const prevKey = process.env.MOBILE_APP_API_KEY;
    process.env.MOBILE_APP_API_KEY = 'test-mobile-key-v94';

    const feedbackRows: any[] = [];
    const usersStore = new Map<string, any>([
      [
        'u-mobile-1',
        {
          id: 'u-mobile-1',
          email: 'wa_919999999999@phone.craftolearn.local',
          name: 'Learner 9999',
          phone: '+919999999999',
          phone_verified: true,
          auth_provider: 'whatsapp_otp',
          role: 'customer',
          is_blocked: false,
          data: { phoneVerified: true, authProvider: 'whatsapp_otp' },
        },
      ],
    ]);

    const fakeFeedbackDb = {
      from: (table: string) => {
        if (table === 'products') {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [
                      { id: 'k1', name: 'Arduino Starter Kit', status: 'published', product_type: 'kit', data: {} },
                      { id: 'p1', name: 'Jumper Wires', status: 'published', product_type: 'part', data: {} },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'feedback') {
          return {
            select: () => {
              const filters: Array<(r: any) => boolean> = [];
              const q: any = {
                eq: (col: string, val: any) => {
                  filters.push((r) => r?.[col] === val);
                  return q;
                },
                or: () => {
                  filters.push(() => false);
                  return q;
                },
                order: () => q,
                limit: async () => ({
                  data: feedbackRows.filter((r) => filters.every((f) => f(r))),
                  error: null,
                }),
              };
              return q;
            },
            insert: (row: any) => ({
              select: () => ({
                single: async () => {
                  feedbackRows.push(row);
                  return { data: row, error: null };
                },
              }),
            }),
          };
        }
        return { upsert: async () => ({ data: null, error: null }) };
      },
    };

    const fakeAuthDb = {
      auth: { admin: { updateUserById: async () => ({ data: {}, error: null }) } },
      from: (table: string) => {
        if (table === 'profiles') return { upsert: async () => ({ data: null, error: null }) };
        return {
          select: () => {
            const filters: Array<(r: any) => boolean> = [];
            const q: any = {
              eq: (col: string, val: any) => {
                filters.push((r) => r?.[col] === val);
                return q;
              },
              or: () => {
                filters.push(() => false);
                return q;
              },
              limit: async () => ({
                data: Array.from(usersStore.values()).filter((r) => filters.every((f) => f(r))),
                error: null,
              }),
              maybeSingle: async () => ({
                data: Array.from(usersStore.values()).find((r) => filters.every((f) => f(r))) || null,
                error: null,
              }),
            };
            return q;
          },
          upsert: async (payload: any) => {
            usersStore.set(payload.id, { ...(usersStore.get(payload.id) || {}), ...payload });
            return { data: payload, error: null };
          },
        };
      },
    };

    const app = express();
    app.use(express.json());
    app.use(
      '/api/mobile',
      createMobileRouter(
        async (token: string) => {
          if (token === 'valid-tok') {
            return {
              uid: 'u-mobile-1',
              email: 'wa_919999999999@phone.craftolearn.local',
              name: 'Learner 9999',
              role: 'customer',
            };
          }
          throw new Error('bad token');
        },
        {
          authSupabase: fakeAuthDb,
          feedbackSupabase: fakeFeedbackDb,
        }
      )
    );

    const server = await new Promise<any>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const base = `http://127.0.0.1:${addr.port}/api/mobile`;

    try {
      // 401 without Bearer token
      const unauth = await fetch(`${base}/feedback/me`, {
        headers: { 'X-App-Key': 'test-mobile-key-v94' },
      });
      assert.equal(unauth.status, 401);

      // GET /feedback/me returns empty existing review + published kit names only (no spare parts)
      const meRes = await fetch(`${base}/feedback/me`, {
        headers: {
          'X-App-Key': 'test-mobile-key-v94',
          Authorization: 'Bearer valid-tok',
        },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as any;
      assert.equal(meJson.ok, true);
      assert.equal(meJson.data.hasSubmitted, false);
      assert.deepEqual(meJson.data.kits, ['Arduino Starter Kit']);

      // POST /feedback creates review (201)
      const createRes = await fetch(`${base}/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'test-mobile-key-v94',
          Authorization: 'Bearer valid-tok',
        },
        body: JSON.stringify({
          rating: 5,
          kitBuilt: 'Arduino Starter Kit',
          message: 'Super clean wiring guide and all parts worked on first try.',
        }),
      });
      assert.equal(createRes.status, 201);
      const createJson = (await createRes.json()) as any;
      assert.equal(createJson.ok, true);
      assert.equal(createJson.data.review.rating, 5);
      assert.equal(createJson.data.review.isApproved, false);
      assert.equal(createJson.data.review.isFeatured, false);
      assert.equal(feedbackRows[0].is_approved, false);
      assert.equal(feedbackRows[0].is_featured, false);
      assert.equal(feedbackRows[0].data.verifiedBuyer, false);

      // Duplicate POST /feedback returns 409
      const dupRes = await fetch(`${base}/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'test-mobile-key-v94',
          Authorization: 'Bearer valid-tok',
        },
        body: JSON.stringify({
          rating: 4,
          message: 'Trying to post a second review for the same account.',
        }),
      });
      assert.equal(dupRes.status, 409);

      // POST /auth/complete-profile succeeds (200)
      const cpRes = await fetch(`${base}/auth/complete-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Key': 'test-mobile-key-v94',
          Authorization: 'Bearer valid-tok',
        },
        body: JSON.stringify({
          fullName: 'Kabir Roy',
          educationLevel: 'College / Degree',
          stemFocus: ['IoT & ESP32'],
        }),
      });
      assert.equal(cpRes.status, 200);
      const cpJson = (await cpRes.json()) as any;
      assert.equal(cpJson.ok, true);
      assert.equal(cpJson.data.user.profileCompleted, true);
      assert.equal(cpJson.data.user.needsProfileCompletion, false);
    } finally {
      if (prevKey === undefined) delete process.env.MOBILE_APP_API_KEY;
      else process.env.MOBILE_APP_API_KEY = prevKey;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('V7.5 SEO, AI-Search, CWV & Cross-Chat Consistency', () => {
  it('enforces single-hop 301 redirects for /lab/:slug, /learn/:slug/lab, and /track, and privacy noindex on /complete-profile & /certificate/:id', async () => {
    const { createApp } = await import('../server');
    const { buildSitemapXml } = await import('../server/lib/seoHtml');
    const appInstance = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'prod-uno-1',
            slug: 'arduino-uno-starter-kit',
            name: 'Arduino Uno Starter Kit',
            category: 'Arduino Kits',
            productType: 'kit',
            price: 799,
            compareAtPrice: 999,
            stock: 10,
            shortDescription: '<p>Bench-tested Arduino Uno kit with sensors and 5-Step Learn guide.</p>',
            status: 'published',
          },
          {
            id: 'prod-draft-1',
            slug: 'hidden-draft-part',
            name: 'Hidden Draft Part',
            category: 'Sensors',
            productType: 'part',
            price: 199,
            stock: 5,
            status: 'draft',
          },
        ],
        projects: [
          {
            id: 'proj-radar-1',
            slug: 'arduino-radar-system',
            title: 'Arduino Radar System',
            shortDescription: 'Ultrasonic radar kit with Servo and OLED.',
          },
        ],
      }),
    });

    const server = await new Promise<Server>((resolve) => {
      const s = appInstance.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;
    const prevCert = process.env.ANDROID_CERT_SHA256;

    try {
      // Single-hop 301 redirects
      const labRes = await fetch(`${base}/lab/arduino-radar-system`, { redirect: 'manual' });
      assert.equal(labRes.status, 301);
      assert.equal(labRes.headers.get('location'), '/learn/arduino-radar-system');

      const learnLabRes = await fetch(`${base}/learn/arduino-radar-system/lab`, { redirect: 'manual' });
      assert.equal(learnLabRes.status, 301);
      assert.equal(learnLabRes.headers.get('location'), '/learn/arduino-radar-system');

      const trackRes = await fetch(`${base}/track`, { redirect: 'manual' });
      assert.equal(trackRes.status, 301);
      assert.equal(trackRes.headers.get('location'), '/track-order');

      // Privacy noindex (HTTP header + meta robots)
      for (const p of ['/complete-profile', '/certificate/CL-CERT-2026-ABCDEF']) {
        const res = await fetch(`${base}${p}`);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
        const html = await res.text();
        assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i);
      }

      // Public /verify-certificate landing page remains indexable
      const verifyLanding = await fetch(`${base}/verify-certificate`);
      assert.equal(verifyLanding.status, 200);
      assert.equal(verifyLanding.headers.get('x-robots-tag'), null);
      const verifyHtml = await verifyLanding.text();
      assert.match(verifyHtml, /<meta\s+name="robots"\s+content="index,\s*follow/i);

      // Sitemap excludes private routes
      const sitemapXml = buildSitemapXml({
        products: [{ slug: 'arduino-uno-starter-kit', title: 'Arduino Uno Starter Kit' }],
      });
      assert.ok(!sitemapXml.includes('/complete-profile'));
      assert.ok(!sitemapXml.includes('/certificate/'));
      assert.ok(sitemapXml.includes('/verify-certificate'));

      // Homepage SSR fallback HTML exposes crawlable links inside <div id="root">
      const homeRes = await fetch(`${base}/`);
      assert.equal(homeRes.status, 200);
      const homeHtml = await homeRes.text();
      const rootMatch = homeHtml.match(/<div\s+id="root">([\s\S]*?)<\/div>/i);
      assert.ok(rootMatch, 'Home HTML must contain populated <div id="root">');
      const rootHtml = rootMatch[1];
      assert.ok(rootHtml.includes('href="/kits"'));
      assert.ok(rootHtml.includes('href="/parts"'));
      assert.ok(rootHtml.includes('href="/shop"'));
      assert.ok(rootHtml.includes('href="/guides"'));
      assert.ok(rootHtml.includes('href="/guides/arduino-uno-vs-esp32-which-kit-to-buy"'));
      assert.ok(rootHtml.includes('href="/guides/science-exhibition-working-model-kits-india"'));
      assert.ok(rootHtml.includes('href="/guides/esp32-iot-mini-project-kits-guide"'));
      assert.ok(rootHtml.includes('href="/guides/beginner-electronics-components-checklist-india"'));
      assert.ok(rootHtml.includes('href="/product/arduino-uno-starter-kit"'));

      // OpenAI Commerce feed serves only published items with stripped descriptions
      const oaiRes = await fetch(`${base}/api/feeds/openai-products.json`);
      assert.equal(oaiRes.status, 200);
      assert.match(String(oaiRes.headers.get('content-type') || ''), /application\/json/i);
      const oaiItems = (await oaiRes.json()) as any[];
      assert.equal(oaiItems.length, 1);
      assert.equal(oaiItems[0].item_id, 'prod-uno-1');
      assert.equal(oaiItems[0].title, 'Arduino Uno Starter Kit');
      assert.ok(!oaiItems[0].description.includes('<p>'));
      assert.equal(oaiItems[0].url, 'https://www.craftolearn.in/product/arduino-uno-starter-kit');
      assert.equal(oaiItems[0].price, '999.00 INR');
      assert.equal(oaiItems[0].sale_price, '799.00 INR');
      assert.equal(oaiItems[0].availability, 'in_stock');
      assert.equal(oaiItems[0].condition, 'new');
      assert.equal(oaiItems[0].brand, 'CraftoLearn');
      assert.equal(oaiItems[0].seller_name, 'CraftoLearn by Origlena');
      assert.equal(oaiItems[0].enable_search, true);
      assert.equal(oaiItems[0].enable_checkout, false);

      // Android Asset Links: 404 when unset, 200 valid JSON when set
      delete process.env.ANDROID_CERT_SHA256;
      const alUnset = await fetch(`${base}/.well-known/assetlinks.json`);
      assert.equal(alUnset.status, 404);

      const sampleSha =
        'aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99';
      process.env.ANDROID_CERT_SHA256 = `${sampleSha}, ${sampleSha.toUpperCase()}`;
      const alSet = await fetch(`${base}/.well-known/assetlinks.json`);
      assert.equal(alSet.status, 200);
      const alJson = (await alSet.json()) as any[];
      assert.equal(alJson[0].target.package_name, 'in.craftolearn.app');
      assert.deepEqual(alJson[0].target.sha256_cert_fingerprints, [sampleSha.toUpperCase()]);
    } finally {
      if (prevCert === undefined) delete process.env.ANDROID_CERT_SHA256;
      else process.env.ANDROID_CERT_SHA256 = prevCert;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('builds robots.txt with repeated private disallows across all AI search bots', async () => {
    const { buildRobotsTxt } = await import('../server/lib/seoHtml');
    const txt = buildRobotsTxt('https://www.craftolearn.in');
    const expectedAgents = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', '*'];
    const requiredDisallows = [
      '/api/',
      '/admin',
      '/account',
      '/cart',
      '/checkout',
      '/pay',
      '/orders',
      '/order',
      '/order-kit',
      '/direct-order',
      '/track-order',
      '/complete-profile',
      '/certificate/',
    ];

    const groups = txt.split(/\n\n+/).filter((g) => g.startsWith('User-agent:'));
    assert.equal(groups.length, expectedAgents.length);
    for (const agent of expectedAgents) {
      const group = groups.find((g) => g.startsWith(`User-agent: ${agent}\n`));
      assert.ok(group, `Missing robots group for ${agent}`);
      assert.ok(group.includes('Allow: /api/feeds/google-merchant.xml'));
      assert.ok(group.includes('Allow: /api/feeds/openai-products.json'));
      assert.ok(group.includes('Allow: /llms.txt'));
      assert.ok(group.includes('Allow: /.well-known/assetlinks.json'));
      for (const dis of requiredDisallows) {
        assert.ok(group.includes(`Disallow: ${dis}`), `${agent} missing Disallow: ${dis}`);
      }
    }
    assert.ok(txt.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));
  });

  it('adapts OnlineStore JSON-LD, Merchant XML, OpenAI feed, and llms.txt dynamically to SHIPPING_SCOPE', async () => {
    const {
      buildOnlineStoreEntity,
      buildGoogleMerchantXml,
      buildOpenAiProductsJson,
      buildDynamicLlmsTxt,
    } = await import('../server/lib/seoHtml');

    const sampleProducts = [
      {
        slug: 'esp32-iot-kit',
        name: 'ESP32 IoT Kit',
        price: 1299,
        stock: 4,
        productType: 'kit' as const,
        status: 'published',
      },
    ];

    // WB_ONLY mode
    const wbOrg = buildOnlineStoreEntity('WB_ONLY') as any;
    assert.equal(wbOrg.hasShippingService.name, 'West Bengal Standard Delivery');
    assert.equal(wbOrg.hasShippingService.shippingConditions[0].shippingDestination.addressRegion, 'WB');
    const wbXml = buildGoogleMerchantXml(sampleProducts, { shippingScope: 'WB_ONLY' });
    assert.ok(wbXml.includes('<g:region>WB</g:region>'));
    assert.ok(wbXml.includes('<g:identifier_exists>no</g:identifier_exists>'));
    const wbOai = buildOpenAiProductsJson(sampleProducts, { shippingScope: 'WB_ONLY' });
    assert.equal(wbOai[0].shipping_scope, 'WB_ONLY');
    const wbLlms = buildDynamicLlmsTxt({ products: sampleProducts, shippingScope: 'WB_ONLY' });
    assert.ok(wbLlms.includes('West Bengal PIN codes'));
    assert.ok(!wbLlms.includes('Free Pan-India delivery'));

    // PAN_INDIA / IN mode
    const inOrg = buildOnlineStoreEntity('IN') as any;
    assert.equal(inOrg.hasShippingService.name, 'Standard Pan-India Delivery');
    assert.equal(inOrg.hasShippingService.shippingConditions[0].shippingDestination.addressRegion, undefined);
    const inXml = buildGoogleMerchantXml(sampleProducts, { shippingScope: 'IN' });
    assert.ok(!inXml.includes('<g:region>WB</g:region>'));
    const inOai = buildOpenAiProductsJson(sampleProducts, { shippingScope: 'IN' });
    assert.equal(inOai[0].shipping_scope, 'PAN_INDIA');
    const inLlms = buildDynamicLlmsTxt({ products: sampleProducts, shippingScope: 'IN' });
    assert.ok(inLlms.includes('Free Pan-India delivery'));
  });

  it('excludes decorative certificate fonts and JetBrains Mono from global index.html', async () => {
    const fsMod = await import('node:fs');
    const html = fsMod.readFileSync('index.html', 'utf-8');
    assert.ok(html.includes('Plus+Jakarta+Sans'));
    assert.ok(!html.includes('Playfair+Display'));
    assert.ok(!html.includes('Cinzel'));
    assert.ok(!html.includes('Great+Vibes'));
    assert.ok(!html.includes('JetBrains+Mono'));
  });
});

describe('V7.6 Trust Fix guardrails, policy consistency, BOM matching & Learn preview', () => {
  it('enforces ratings truth: 0 reviews never qualify for public rating UI or schema', async () => {
    const { hasPublicVerifiedRating } = await import('../src/utils/v76Guardrails');
    assert.equal(hasPublicVerifiedRating({ averageRating: 4.8, totalReviews: 0 }), false);
    assert.equal(hasPublicVerifiedRating({ averageRating: 0, totalReviews: 5 }), false);
    assert.equal(hasPublicVerifiedRating({ averageRating: 0, totalReviews: 0 }), false);
    assert.equal(hasPublicVerifiedRating({ averageRating: 4.6, totalReviews: 3 }), true);
  });

  it('prevents BOM components from self-linking to parent kit or matching other kits', async () => {
    const { resolveProjectMappedComponents, isParentKitForProject } = await import(
      '../src/services/projectShopIntegrationService'
    );

    const parkingProject: any = {
      id: 'proj-parking',
      slug: 'smart-ultrasonic-parking-assistant',
      title: 'Smart Ultrasonic Parking Assistant',
      status: 'published',
      productId: 'kit-parking',
      requiredComponents: [
        { name: 'Arduino Uno R3', quantity: 1, isRequired: true },
        { name: 'HC-SR04 Ultrasonic Sensor', quantity: 1, isRequired: true },
        { name: 'Custom Acrylic Stand', quantity: 1, isRequired: true },
      ],
    };

    const catalog: any[] = [
      {
        id: 'kit-parking',
        name: 'Smart Ultrasonic Parking Assistant Kit (Arduino Uno + HC-SR04)',
        slug: 'smart-ultrasonic-parking-kit',
        productType: 'kit',
        projectId: 'proj-parking',
        linkedProjectSlug: 'smart-ultrasonic-parking-assistant',
        status: 'published',
        price: 799,
        stock: 10,
      },
      {
        id: 'kit-other',
        name: 'Arduino Uno Starter Robotics Kit',
        slug: 'arduino-uno-starter-robotics-kit',
        productType: 'kit',
        status: 'published',
        price: 1299,
        stock: 5,
      },
      {
        id: 'part-uno',
        name: 'Arduino Uno R3 Compatible Board',
        slug: 'arduino-uno-r3-board',
        productType: 'part',
        status: 'published',
        price: 399,
        stock: 8,
      },
    ];

    assert.equal(isParentKitForProject(catalog[0], parkingProject), true);
    assert.equal(isParentKitForProject(catalog[2], parkingProject), false);

    const mapped = resolveProjectMappedComponents(parkingProject, catalog);
    assert.equal(mapped.length, 3);
    assert.equal(mapped[0].matchedProduct?.id, 'part-uno');
    assert.equal(mapped[1].matchedProduct, undefined);
    assert.equal(mapped[2].matchedProduct, undefined);
  });

  it('triggers coupon safety guardrail on test/free/high-discount/no-min-spend coupons', async () => {
    const { evaluateCouponRisk } = await import('../src/utils/v76Guardrails');
    assert.equal(
      evaluateCouponRisk({ code: 'STUDENT10', discountType: 'percentage', discountValue: 10, minSpend: 0 })
        .requiresConfirmation,
      false
    );
    const testCoupon = evaluateCouponRisk({
      code: 'TEST50',
      discountType: 'percentage',
      discountValue: 50,
      minSpend: 0,
    });
    assert.equal(testCoupon.requiresConfirmation, true);
    assert.equal(testCoupon.riskLevel, 'high');

    const bigFlat = evaluateCouponRisk({
      code: 'STEM500',
      discountType: 'fixed',
      discountValue: 500,
      minSpend: 0,
    });
    assert.equal(bigFlat.requiresConfirmation, true);
  });

  it('computes read-only catalog data-quality warnings accurately', async () => {
    const { computeCatalogDataWarnings } = await import('../src/utils/v76Guardrails');
    const warnings = computeCatalogDataWarnings({
      products: [
        {
          id: 'p-1',
          name: 'Smart Plant Watering Kit',
          slug: 'smart-plant-watering-kit',
          productType: 'kit',
          status: 'published',
          price: 999,
          compareAtPrice: 799,
          shortDescription: 'Uses Arduino Uno and ESP32 WiFi together',
          averageRating: 4.9,
          reviewCount: 0,
          categoryId: 'cat-1',
        } as any,
        {
          id: 'p-2',
          name: 'HC-SR04 Sensor',
          slug: 'hc-sr04-sensor',
          productType: 'part',
          status: 'published',
          price: 99,
          shortDescription: 'Includes 5-Step Learn guide and code included',
          categoryId: 'cat-1',
        } as any,
      ],
      projects: [
        {
          id: 'proj-1',
          slug: 'demo-proj',
          title: 'Demo Project',
          productId: 'p-1',
          kitContents: [{ name: 'Kit Box', quantity: 1, componentId: 'p-1' }],
        } as any,
      ],
      categories: [
        { id: 'cat-1', name: 'Arduino & ATL Labs', slug: 'arduino-atl-1' } as any,
        { id: 'cat-2', name: 'Arduino & ATL Labs', slug: 'arduino-atl-2' } as any,
      ],
    });

    const ids = warnings.map((w) => w.id);
    assert.ok(ids.includes('rating-no-reviews-p-1'));
    assert.ok(ids.includes('mrp-below-price-p-1'));
    assert.ok(ids.includes('plant-controller-mismatch-p-1'));
    assert.ok(ids.includes('part-kit-claim-p-2'));
    assert.ok(ids.includes('bom-self-link-proj-1'));
    assert.ok(ids.includes('empty-category-cat-2'));
    assert.ok(ids.some((id) => id.startsWith('dup-category-')));
  });

  it('enforces Learn 2-of-5 free preview lock for non-buyers and unlocks all 5 for buyers', async () => {
    const { buildLearnPreviewState } = await import('../src/utils/v76Guardrails');
    const steps = ['Intro', 'Checklist', 'Code', 'Diagram', 'Submit'];

    const preview = buildLearnPreviewState(steps, false);
    assert.equal(preview.isPreviewOnly, true);
    assert.equal(preview.freeStepCount, 2);
    assert.equal(preview.lockedStepCount, 3);
    assert.equal(preview.isStepLocked(0), false);
    assert.equal(preview.isStepLocked(1), false);
    assert.equal(preview.isStepLocked(2), true);
    assert.equal(preview.isStepLocked(3), true);
    assert.equal(preview.isStepLocked(4), true);

    const unlocked = buildLearnPreviewState(steps, true);
    assert.equal(unlocked.isPreviewOnly, false);
    assert.equal(unlocked.lockedStepCount, 0);
    assert.equal(unlocked.isStepLocked(4), false);
  });

  it('excludes tagged test orders and calculates pending-dispatch age', async () => {
    const { isTestOrder, getPendingDispatchAgeHours } = await import('../src/utils/v76Guardrails');
    assert.equal(isTestOrder({ isTestOrder: true }), true);
    assert.equal(isTestOrder({ notes: 'Internal [TEST] checkout run' }), true);
    assert.equal(isTestOrder({ shippingAddress: { email: 'student@gmail.com' } as any }), false);

    const now = Date.UTC(2026, 11, 31, 12, 0, 0);
    const created = new Date(now - 30 * 60 * 60 * 1000).toISOString();
    assert.equal(
      getPendingDispatchAgeHours(
        { paymentStatus: 'paid', orderStatus: 'processing', createdAt: created },
        now
      ),
      30
    );
    assert.equal(
      getPendingDispatchAgeHours(
        { paymentStatus: 'paid', orderStatus: 'delivered', createdAt: created },
        now
      ),
      null
    );
  });

  it('ignores stale product JSONB ratings unless real approved feedback rows exist', async () => {
    const { computeApprovedProductReviewStats } = await import('../src/utils/v76Guardrails');
    const { buildServerProductStructuredData } = await import('../server/lib/seoHtml');

    // No approved reviews (only pending/unapproved) -> undefined even if product had stale rating
    const none = computeApprovedProductReviewStats(
      [
        { is_approved: false, rating: 5, data: { productSlug: 'esp32-kit', isApproved: false } },
        { is_approved: true, rating: null, data: { productSlug: 'esp32-kit' } },
      ],
      { id: 'p-1', slug: 'esp32-kit', name: 'ESP32 Kit' }
    );
    assert.equal(none, undefined);

    const schemaNoRating = buildServerProductStructuredData({
      name: 'ESP32 Kit',
      description: 'Test kit',
      canonicalUrl: 'https://www.craftolearn.in/product/esp32-kit',
      categoryLabel: 'Project Kits',
      categoryPath: '/kits',
      price: 999,
      reviewStats: none,
    });
    const prodNodeNoRating = (schemaNoRating['@graph'] as any[]).find((n) => n['@type'] === 'Product');
    assert.equal(prodNodeNoRating.aggregateRating, undefined);

    // Real approved reviews -> accurate average and count
    const real = computeApprovedProductReviewStats(
      [
        { is_approved: true, rating: 5, data: { productSlug: 'esp32-kit' } },
        { is_approved: true, rating: 4, data: { projectName: 'ESP32 Kit' } },
        { is_approved: false, rating: 1, data: { productSlug: 'esp32-kit' } },
        { is_approved: true, rating: 5, data: { productSlug: 'other-kit' } },
      ],
      { id: 'p-1', slug: 'esp32-kit', name: 'ESP32 Kit' }
    );
    assert.deepEqual(real, { reviewCount: 2, averageRating: 4.5 });
  });

  it('aligns shipping threshold >= rule with policy copy and sorts non-empty categories by admin sortOrder', async () => {
    const {
      computeShippingFee,
      FREE_SHIPPING_THRESHOLD,
      getShippingPolicyConfig,
      STANDARD_SHIPPING_FEE,
    } = await import('../src/utils/shipping');
    const { classifyCatalog } = await import('../src/utils/catalog');

    assert.equal(computeShippingFee(FREE_SHIPPING_THRESHOLD - 1), STANDARD_SHIPPING_FEE);
    assert.equal(computeShippingFee(FREE_SHIPPING_THRESHOLD), 0);
    assert.match(getShippingPolicyConfig('WB_ONLY').summaryText, /of ₹999 and above/);
    assert.match(getShippingPolicyConfig('PAN_INDIA').summaryText, /of ₹999 and above/);

    const classified = classifyCatalog(
      [
        { id: 'part-1', slug: 'uno', name: 'Uno', price: 399, stock: 5, status: 'published', productType: 'part', categoryId: 'c-boards', categoryName: 'Boards' } as any,
        { id: 'part-2', slug: 'ir', name: 'IR Sensor', price: 49, stock: 10, status: 'published', productType: 'part', categoryId: 'c-sensors', categoryName: 'Sensors' } as any,
      ],
      [],
      [
        { id: 'c-sensors', slug: 'sensors', name: 'Sensors', sortOrder: 20 } as any,
        { id: 'c-boards', slug: 'boards', name: 'Boards', sortOrder: 10 } as any,
        { id: 'c-empty', slug: 'empty', name: 'Empty Category', sortOrder: 1 } as any,
      ]
    );
    assert.deepEqual(
      classified.partCategories.map((c) => c.name),
      ['Boards', 'Sensors']
    );
  });

  it('redirects /products/:slug 301 to canonical /product/:slug and keeps feeds free of fake ratings/GTINs', async () => {
    const { createApp } = await import('../server');
    const { buildGoogleMerchantXml, buildOpenAiProductsJson } = await import('../server/lib/seoHtml');
    const app = await createApp({
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'prod-1',
            slug: 'uno-r3-board',
            name: 'Arduino Uno R3 Board',
            price: 499,
            stock: 10,
            productType: 'part',
            status: 'published',
          },
        ],
        projects: [],
      }),
    });

    const server = app.listen(0);
    try {
      const addr = server.address() as any;
      const res = await fetch(`http://127.0.0.1:${addr.port}/products/uno-r3-board?ref=nav`, {
        redirect: 'manual',
      });
      assert.equal(res.status, 301);
      assert.equal(res.headers.get('location'), '/product/uno-r3-board?ref=nav');
    } finally {
      server.close();
    }

    const xml = buildGoogleMerchantXml([
      {
        id: 'prod-1',
        slug: 'uno-r3-board',
        name: 'Arduino Uno R3 Board',
        price: 499,
        stock: 10,
        productType: 'part',
        status: 'published',
        averageRating: 4.9,
        reviewCount: 128,
      },
    ]);
    assert.ok(!xml.includes('<g:gtin>'));
    assert.ok(!xml.includes('rating'));
    assert.ok(xml.includes('<g:identifier_exists>no</g:identifier_exists>'));

    const jsonFeed = buildOpenAiProductsJson([
      {
        id: 'prod-1',
        slug: 'uno-r3-board',
        name: 'Arduino Uno R3 Board',
        price: 499,
        stock: 10,
        productType: 'part',
        status: 'published',
        averageRating: 4.9,
        reviewCount: 128,
      },
    ]);
    assert.equal(jsonFeed.length, 1);
    assert.equal(jsonFeed[0].price, '499.00 INR');
    assert.equal((jsonFeed[0] as any).rating, undefined);
    assert.equal((jsonFeed[0] as any).review_count, undefined);
  });

  it('enforces owner-confirmed V7.6 DECISION BLOCK policy defaults', async () => {
    const {
      FREE_SHIPPING_THRESHOLD,
      STANDARD_SHIPPING_FEE,
      STORE_RETURN_POLICY,
      STORE_SHIPPING_POLICY,
      computeShippingFee,
      resolveShippingScope,
    } = await import('../src/utils/shipping');
    const { getServerShippingScope } = await import('../server/lib/pricing');

    assert.equal(FREE_SHIPPING_THRESHOLD, 999);
    assert.equal(STANDARD_SHIPPING_FEE, 49);
    assert.equal(computeShippingFee(998), 49);
    assert.equal(computeShippingFee(999), 0);
    assert.equal(STORE_SHIPPING_POLICY.handlingMinDays, 1);
    assert.equal(STORE_SHIPPING_POLICY.handlingMaxDays, 2);
    assert.equal(STORE_SHIPPING_POLICY.transitMinDays, 3);
    assert.equal(STORE_SHIPPING_POLICY.transitMaxDays, 7);
    assert.equal(STORE_RETURN_POLICY.merchantReturnDays, 7);
    assert.equal(resolveShippingScope(''), 'PAN_INDIA');
    assert.equal(resolveShippingScope(undefined), 'PAN_INDIA');
    assert.equal(resolveShippingScope('WB_ONLY'), 'WB_ONLY');
    assert.equal(getServerShippingScope(), 'PAN_INDIA');
  });

  it('locks feedback trust defaults, server-side verifiedBuyer, certificate signatories, and Pan-India footer copy', async () => {
    const { STORE_POLICIES, isPublicRowVisible, sanitizeSelfWritePayload } = await import(
      '../server/lib/storePolicy'
    );
    const { hasPaidOrderForFeedback } = await import('../server/lib/feedbackApi');
    const { DEFAULT_CERTIFICATE_CONFIG } = await import('../server/lib/certificates');
    const { DEFAULT_CERTIFICATE_SETTINGS } = await import('../src/services/certificateService');
    const { getShippingPolicyConfig } = await import('../src/utils/shipping');

    // Public visibility requires explicit is_approved === true
    assert.equal(isPublicRowVisible('feedback', { is_approved: undefined }), false);
    assert.equal(isPublicRowVisible('feedback', { is_approved: false }), false);
    assert.equal(isPublicRowVisible('feedback', { is_approved: true }), true);

    // toColumns strictly defaults to false
    const cols = STORE_POLICIES.feedback.toColumns('fb-1', { userId: 'u1', rating: 5, message: 'Great' });
    assert.equal(cols.is_approved, false);
    assert.equal(cols.is_featured, false);
    assert.equal(cols.data.isApproved, false);
    assert.equal(cols.data.isFeatured, false);

    // Non-admin clients cannot self-approve, self-feature, or forge verifiedBuyer
    const sanitized = sanitizeSelfWritePayload(
      'feedback',
      'fb-1',
      { isApproved: true, isFeatured: true, verifiedBuyer: true, message: 'Nice kit' },
      null,
      { uid: 'u1', email: 'u1@example.com', role: 'customer' } as any,
      false
    );
    assert.equal(sanitized.isApproved, false);
    assert.equal(sanitized.isFeatured, false);
    assert.equal(sanitized.verifiedBuyer, false);

    // Existing row flags are preserved on non-admin update
    const updated = sanitizeSelfWritePayload(
      'feedback',
      'fb-1',
      { isApproved: true, isFeatured: true, verifiedBuyer: true, message: 'Edited' },
      { is_approved: false, is_featured: false, data: { isApproved: false, isFeatured: false, verifiedBuyer: false } },
      { uid: 'u1', email: 'u1@example.com', role: 'customer' } as any,
      false
    );
    assert.equal(updated.isApproved, false);
    assert.equal(updated.isFeatured, false);
    assert.equal(updated.verifiedBuyer, false);

    // hasPaidOrderForFeedback verifies only real paid, non-test, non-cancelled orders matching target item
    const orderRows = [
      {
        id: 'o-unpaid',
        user_id: 'u-1',
        payment_status: 'pending',
        order_status: 'pending',
        items: [{ title: 'Arduino Starter Kit' }],
        data: {},
      },
      {
        id: 'o-test',
        user_id: 'u-1',
        payment_status: 'paid',
        order_status: 'delivered',
        items: [{ title: 'Arduino Starter Kit' }],
        data: { isTestOrder: true },
      },
      {
        id: 'o-paid',
        user_id: 'u-2',
        payment_status: 'paid',
        order_status: 'delivered',
        items: [{ title: 'ESP32 Smart Plant Kit', slug: 'esp32-smart-plant-kit' }],
        data: {},
      },
    ];
    const mockOrdersDb = {
      from: (table: string) => ({
        select: () => ({
          eq: (_col: string, val: string) => ({
            limit: async () => ({
              data: table === 'orders' ? orderRows.filter((r) => r.user_id === val) : [],
              error: null,
            }),
          }),
        }),
      }),
    };
    assert.equal(await hasPaidOrderForFeedback(mockOrdersDb, 'u-1', 'Arduino Starter Kit'), false);
    assert.equal(await hasPaidOrderForFeedback(mockOrdersDb, 'u-2', 'Arduino Starter Kit'), false);
    assert.equal(await hasPaidOrderForFeedback(mockOrdersDb, 'u-2', 'ESP32 Smart Plant Kit'), true);

    // Certificate defaults contain no placeholder signatory names
    const certJson = JSON.stringify({ DEFAULT_CERTIFICATE_CONFIG, DEFAULT_CERTIFICATE_SETTINGS });
    assert.ok(!certJson.includes('P. Sengupta'));
    assert.ok(!certJson.includes('Dr. A. Sharma'));
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.signatory1.name, 'Jarjish Alam');
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.signatory1.enabled, true);
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.signatory2.name, '');
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.signatory2.enabled, false);
    assert.equal(DEFAULT_CERTIFICATE_SETTINGS.signatory1.name, 'Jarjish Alam');
    assert.equal(DEFAULT_CERTIFICATE_SETTINGS.signatory2.name, '');
    assert.equal(DEFAULT_CERTIFICATE_SETTINGS.signatory2.enabled, false);

    // Pan-India dispatch copy must not claim West Bengal-only dispatch
    const panIndia = getShippingPolicyConfig('PAN_INDIA');
    assert.ok(!panIndia.dispatchNote.includes('West Bengal'));
    assert.ok(!panIndia.dispatchNote.includes('Kolkata'));
    assert.ok(panIndia.dispatchNote.includes('Pan-India'));
  });
});

describe('V7.6 Round 2 P0 fixes — Category Isolation, BOM Board Variants, Social & Copy Guardrails', () => {
  it('prevents unrelated products from leaking into displays-modules and robotics categories', async () => {
    const {
      getSeoCategoryBySlug,
      matchesSeoCategory,
    } = await import('../src/config/seoCategories');

    const displaysCat = getSeoCategoryBySlug('part', 'displays-modules');
    const roboticsCat = getSeoCategoryBySlug('kit', 'robotics');
    assert.ok(displaysCat);
    assert.ok(roboticsCat);

    // Unrelated items must NOT leak
    assert.equal(
      matchesSeoCategory('Arduino Uno R3 Board ATmega328P Microcontroller Module with USB Cable', displaysCat),
      false
    );
    assert.equal(
      matchesSeoCategory('ESP32 WiFi Bluetooth Dev Module Board', displaysCat),
      false
    );
    assert.equal(
      matchesSeoCategory(
        'Smart Auto Plant Watering Kit with ESP32 web dashboard, soil moisture sensor, mini water pump motor, buzzer, LED',
        roboticsCat
      ),
      false
    );

    // Genuine matching items MUST match
    assert.equal(matchesSeoCategory('0.96 inch I2C OLED Display SSD1306 128x64', displaysCat), true);
    assert.equal(matchesSeoCategory('16x2 LCD Display with I2C Backpack', displaysCat), true);
    assert.equal(matchesSeoCategory('4WD Autonomous Robot Car Chassis Kit', roboticsCat), true);
    assert.equal(matchesSeoCategory('Line Follower Robotics Kit', roboticsCat), true);
  });

  it('prevents Arduino Uno R3 BOM entries from matching Arduino Mega 2560 spare parts', async () => {
    const { resolveProjectMappedComponents } = await import(
      '../src/services/projectShopIntegrationService'
    );

    const project = {
      id: 'proj-parking',
      slug: 'smart-ultrasonic-parking-assistant',
      title: 'Smart Ultrasonic Parking Assistant',
      status: 'published',
      requiredComponents: [{ name: 'Arduino Uno R3 Board', quantity: 1, isRequired: true }],
    } as any;

    const megaOnly = [
      {
        id: 'part-mega',
        name: 'Arduino Mega 2560 R3 Board',
        slug: 'arduino-mega-2560',
        productType: 'part',
        status: 'published',
        price: 1299,
        stock: 10,
      } as any,
    ];
    const megaResult = resolveProjectMappedComponents(project, megaOnly);
    assert.equal(megaResult[0]?.matchedProduct, undefined);

    const megaAndUno = [
      ...megaOnly,
      {
        id: 'part-uno',
        name: 'Arduino Uno R3 Board',
        slug: 'arduino-uno-r3',
        productType: 'part',
        status: 'published',
        price: 499,
        stock: 10,
      } as any,
    ];
    const unoResult = resolveProjectMappedComponents(project, megaAndUno);
    assert.equal(unoResult[0]?.matchedProduct?.id, 'part-uno');
    assert.equal(unoResult[0]?.matchedProduct?.price, 499);
  });

  it('verifies Round 2 storefront copy, Instagram social default, empty-review gate, and 5-Step Learn outline', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

    const brandSrc = read('src/config/brand.ts');
    assert.ok(brandSrc.includes('https://www.instagram.com/craftolearn'));
    assert.match(brandSrc, /youtube:\s*\(import\.meta\.env\.VITE_SOCIAL_YOUTUBE\s*\|\|\s*''\)/);
    assert.match(brandSrc, /github:\s*\(import\.meta\.env\.VITE_SOCIAL_GITHUB\s*\|\|\s*''\)/);
    assert.match(brandSrc, /linkedin:\s*\(import\.meta\.env\.VITE_SOCIAL_LINKEDIN\s*\|\|\s*''\)/);

    const termsSrc = read('src/pages/TermsPage.tsx');
    assert.ok(!termsSrc.includes('via Supabase Auth'));
    assert.ok(!termsSrc.includes('paymentMethodsLabel.toLowerCase()'));
    assert.ok(!termsSrc.includes('({BRAND.legalName}, {BRAND.address})'));

    const privacySrc = read('src/pages/PrivacyPage.tsx');
    assert.ok(!privacySrc.includes('Supabase'));

    const loginSrc = read('src/pages/LoginPage.tsx');
    assert.ok(!loginSrc.includes('Supabase Auth'));

    const productSrc = read('src/pages/ProductDetailPage.tsx');
    assert.ok(!productSrc.includes('Instant UPI Discount'));
    assert.ok(!productSrc.includes('3–5 business days'));
    assert.ok(!productSrc.includes('3–5 days'));
    assert.ok(productSrc.includes('Shipping Policy'));

    const projectSrc = read('src/pages/ProjectDetailPage.tsx');
    assert.ok(projectSrc.includes('Step 05'));
    assert.ok(!projectSrc.includes('Module 04'));
    assert.ok(projectSrc.includes('authLoading'));

    const faqSrc = read('src/pages/FaqPage.tsx');
    assert.ok(!faqSrc.includes('free above ₹'));
    assert.ok(!faqSrc.includes('free at ₹'));

    const guideDetailSrc = read('src/pages/GuideDetailPage.tsx');
    assert.ok(!guideDetailSrc.includes('Orders above ₹'));

    const cartSrc = read('src/pages/CartPage.tsx');
    assert.ok(!cartSrc.includes('3–5 business days'));

    const reviewsSrc = read('src/components/home/HomeReviewsSection.tsx');
    assert.ok(reviewsSrc.includes('if (loading || reviews.length === 0)'));

    const authSrc = read('src/context/AuthContext.tsx');
    assert.ok(authSrc.includes('const isAdmin = Boolean(currentUser) && role === \'admin\''));
  });
});

describe('SEO Optimization Round regression checks', () => {
  it('includes Instagram sameAs and contactPoint in index.html, seoManager, and buildOnlineStoreEntity', async () => {
    const fs = await import('node:fs');
    const html = fs.readFileSync('index.html', 'utf8');
    assert.ok(html.includes('https://www.instagram.com/craftolearn'));
    assert.ok(html.includes('"sameAs"'));
    assert.ok(html.includes('"contactPoint"'));
    assert.ok(html.includes('twitter:image:alt'));
    assert.ok(!html.includes('robotics kit for students'));
    assert.ok(!html.includes('West Bengal and India'));

    const seoMgr = fs.readFileSync('src/utils/seoManager.ts', 'utf8');
    assert.ok(seoMgr.includes('sameAs: getPublicSocialLinks()'));
    assert.ok(seoMgr.includes("'/feedback'"));
    assert.ok(seoMgr.includes('og:image:alt'));
    assert.ok(seoMgr.includes('twitter:image:alt'));

    const { buildOnlineStoreEntity } = await import('../server/lib/seoHtml');
    const entity = buildOnlineStoreEntity('PAN_INDIA') as any;
    assert.deepEqual(entity.sameAs, ['https://www.instagram.com/craftolearn']);
    assert.equal(entity.email, 'craftolearn@gmail.com');
    assert.equal(entity.logo, 'https://www.craftolearn.in/brand/logo-mark.png');
    assert.equal(entity.contactPoint.email, 'craftolearn@gmail.com');
  });

  it('keeps public/llms.txt, dynamic llms.txt, Merchant XML, and OpenAI feed free of stale policies, fake ratings, and fake GTINs', async () => {
    const fs = await import('node:fs');
    const {
      buildDynamicLlmsTxt,
      buildGoogleMerchantXml,
      buildOpenAiProductsJson,
    } = await import('../server/lib/seoHtml');

    const staticLlms = fs.readFileSync('public/llms.txt', 'utf8');
    assert.ok(staticLlms.includes('₹49 flat shipping below ₹999'));
    assert.ok(staticLlms.includes('₹999 and above'));
    assert.ok(staticLlms.includes('1–2 business days'));
    assert.ok(staticLlms.includes('3–7 business days'));
    assert.ok(staticLlms.includes('7-day defective/DOA'));
    assert.ok(staticLlms.includes('Instant UPI only'));
    assert.ok(staticLlms.includes('https://www.instagram.com/craftolearn'));
    assert.ok(!staticLlms.includes('₹79'));
    assert.ok(!staticLlms.includes('10-day'));
    assert.ok(!staticLlms.includes('free delivery above ₹999'));
    assert.ok(!staticLlms.includes('/kits/robotics'));
    assert.ok(!staticLlms.includes('/parts/displays-modules'));

    const liveCatalog = [
      {
        id: 'kit-parking',
        slug: 'smart-ultrasonic-parking-assistant',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        productType: 'kit' as const,
        category: 'Arduino Kits',
        price: 1199,
        stock: 5,
        status: 'published',
        averageRating: 4.9,
        reviewCount: 0,
      },
      {
        id: 'kit-plant',
        slug: 'smart-auto-plant-watering',
        name: 'Smart Auto Plant Watering Kit',
        productType: 'kit' as const,
        category: 'ESP32 & IoT Kits',
        price: 999,
        stock: 5,
        status: 'published',
      },
      {
        id: 'part-uno',
        slug: 'arduino-uno-r3',
        name: 'Arduino Uno R3',
        productType: 'part' as const,
        category: 'Microcontrollers',
        price: 399,
        stock: 10,
        status: 'published',
      },
      {
        id: 'part-esp32',
        slug: 'esp32-nodemcu',
        name: 'ESP32 NodeMCU',
        productType: 'part' as const,
        category: 'Microcontrollers',
        price: 499,
        stock: 8,
        status: 'published',
      },
    ];

    const dynLlms = buildDynamicLlmsTxt({
      products: liveCatalog,
      shippingScope: 'PAN_INDIA',
      activeCategoryPaths: ['/kits/arduino', '/kits/esp32-iot', '/parts/microcontrollers'],
    });
    assert.ok(dynLlms.includes('Instant UPI only (no Cash on Delivery / COD)'));
    assert.ok(dynLlms.includes('https://www.instagram.com/craftolearn'));
    assert.ok(!dynLlms.includes('/kits/robotics'));
    assert.ok(!dynLlms.includes('/parts/displays-modules'));
    assert.ok(!dynLlms.includes('₹79'));
    assert.ok(!dynLlms.includes('10-day'));

    const xml = buildGoogleMerchantXml(liveCatalog, { shippingScope: 'PAN_INDIA' });
    // >= 999 ships free (0.00 INR), < 999 ships ₹49 (49.00 INR)
    assert.ok(xml.includes('<g:price>0.00 INR</g:price>'));
    assert.ok(xml.includes('<g:price>49.00 INR</g:price>'));
    assert.ok(xml.includes('<g:identifier_exists>no</g:identifier_exists>'));
    assert.ok(!xml.includes('<g:gtin>'));
    assert.ok(!xml.includes('4.9'));

    const oai = buildOpenAiProductsJson(liveCatalog, { shippingScope: 'PAN_INDIA' });
    assert.equal(oai.length, 4);
    assert.equal(oai[0].shipping_scope, 'PAN_INDIA');
    assert.equal((oai[0] as any).rating, undefined);
  });

  it('serves unique noindex,follow meta for /feedback and /learn/:slug, 301 for /products/:slug, and clean robots.txt/sitemap.xml', async () => {
    const { createApp } = await import('../server');
    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: 'kit-1',
            slug: 'smart-ultrasonic-parking-assistant',
            name: 'Smart Ultrasonic Parking Assistant Kit',
            category: 'Arduino',
            productType: 'kit',
            price: 1199,
            stock: 5,
            status: 'published',
          },
          {
            id: 'part-uno',
            slug: 'arduino-uno-r3',
            name: 'Arduino Uno R3',
            category: 'Microcontrollers',
            productType: 'part',
            price: 399,
            stock: 0,
            status: 'published',
          },
        ],
        projects: [],
      }),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}`;

      const feedbackRes = await fetch(`${base}/feedback`);
      assert.equal(feedbackRes.status, 200);
      const feedbackHtml = await feedbackRes.text();
      assert.ok(feedbackHtml.includes('<title>Builder Feedback &amp; Reviews | CraftoLearn</title>'));
      assert.ok(feedbackHtml.includes('content="noindex, follow"'));

      const learnSlugRes = await fetch(`${base}/learn/smart-auto-plant-watering`);
      assert.equal(learnSlugRes.status, 200);
      const learnSlugHtml = await learnSlugRes.text();
      assert.ok(learnSlugHtml.includes('Smart Auto Plant Watering — 5-Step Learn | CraftoLearn'));
      assert.ok(learnSlugHtml.includes('content="noindex, follow"'));

      const redirectRes = await fetch(`${base}/products/smart-ultrasonic-parking-assistant`, {
        redirect: 'manual',
      });
      assert.equal(redirectRes.status, 301);
      assert.equal(redirectRes.headers.get('location'), '/product/smart-ultrasonic-parking-assistant');

      // Out-of-stock part must not appear in comparison guide liveMatches
      const guideRes = await fetch(`${base}/guides/arduino-uno-vs-esp32-which-kit-to-buy`);
      const guideHtml = await guideRes.text();
      assert.ok(!guideHtml.includes('/product/arduino-uno-r3'));

      const faqRes = await fetch(`${base}/faq`);
      const faqHtml = await faqRes.text();
      assert.ok(faqHtml.includes('"@type":"FAQPage"'));
      assert.ok(faqHtml.includes('What age groups are CraftoLearn kits designed for?'));

      const sitemapRes = await fetch(`${base}/sitemap.xml`);
      const sitemapXml = await sitemapRes.text();
      assert.ok(!sitemapXml.includes('/kits/robotics'));
      assert.ok(!sitemapXml.includes('/parts/displays-modules'));
      assert.ok(!sitemapXml.includes('/admin'));
      assert.ok(!sitemapXml.includes('/cart'));
      assert.ok(!sitemapXml.includes('/checkout'));
      assert.ok(!sitemapXml.includes('/feedback'));
      assert.ok(sitemapXml.includes('https://www.craftolearn.in/kits/arduino'));

      const robotsRes = await fetch(`${base}/robots.txt`);
      const robotsTxt = await robotsRes.text();
      assert.ok(robotsTxt.includes('Disallow: /admin'));
      assert.ok(robotsTxt.includes('Disallow: /api/'));
      assert.ok(robotsTxt.includes('Disallow: /cart'));
      assert.ok(robotsTxt.includes('Disallow: /checkout'));
      assert.ok(robotsTxt.includes('Disallow: /account'));
      assert.ok(robotsTxt.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('P0 Soft 404 fix — /product/:slug and /projects/:slug SSR indexability & canonical parity', () => {
  it('serves HTTP 200 with indexable SSR HTML, image, price, JSON-LD, and internal links for valid product & project slugs, 404 for invalid, and 301 for aliases', async () => {
    const { createApp } = await import('../server');
    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: [
          {
            id: '675f1a2b3c4d5e6f7a8b9c01',
            slug: 'esp32-nodemcu-development-board-2',
            name: 'ESP32 NodeMCU Development Board',
            shortDescription: 'Dual-core WiFi and Bluetooth microcontroller board tested in India.',
            description: 'Pre-tested ESP32 NodeMCU dev board for IoT dashboards and DIY electronics projects.',
            category: 'Microcontrollers',
            productType: 'part',
            price: 499,
            stock: 12,
            image: '/images/esp32-nodemcu.jpg',
            status: 'published',
          },
          {
            id: '675f1a2b3c4d5e6f7a8b9c02',
            slug: 'arduino-uno-r3',
            name: 'Arduino Uno R3',
            shortDescription: 'Beginner-friendly ATmega328P board for school projects.',
            category: 'Microcontrollers',
            productType: 'part',
            price: 399,
            stock: 8,
            image: 'https://www.craftolearn.in/images/uno-r3.jpg',
            status: 'published',
          },
          {
            id: '675f1a2b3c4d5e6f7a8b9c03',
            slug: 'smart-auto-plant-watering-system-kit',
            name: 'Smart Auto Plant Watering System Kit',
            shortDescription: 'ESP32-powered automatic plant watering kit with 5-Step Learn guide.',
            category: 'ESP32 & IoT Kits',
            productType: 'kit',
            price: 999,
            stock: 4,
            image: '/images/plant-kit.jpg',
            status: 'published',
          },
        ],
        projects: [
          {
            id: 'proj-plant-01',
            slug: 'smart-auto-plant-watering',
            title: 'Smart Auto Plant Watering Kit',
            shortDescription: 'ESP32-powered automatic plant watering project with live web dashboard.',
            description: 'Build a real soil-moisture-controlled plant watering system with ESP32 and mini pump.',
            category: 'IoT',
            price: 999,
            stock: 4,
            image: '/images/plant-kit.jpg',
            status: 'published',
          },
        ],
      }),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}`;

      // 1. Valid product slug -> 200 indexable HTML with H1, price, desc, img, Product JSON-LD, internal links
      const prodRes = await fetch(`${base}/product/esp32-nodemcu-development-board-2`);
      assert.equal(prodRes.status, 200);
      const prodHtml = await prodRes.text();
      assert.ok(prodHtml.includes('<title>ESP32 NodeMCU Development Board — ₹499 | CraftoLearn</title>'));
      assert.ok(prodHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/product/esp32-nodemcu-development-board-2" />'));
      assert.ok(/<meta\s+name="robots"\s+content="index, follow/i.test(prodHtml));
      assert.ok(!/content="noindex/i.test(prodHtml));
      assert.ok(prodHtml.includes('<h1>ESP32 NodeMCU Development Board</h1>'));
      assert.ok(prodHtml.includes('₹499'));
      assert.ok(prodHtml.includes('Dual-core WiFi and Bluetooth microcontroller board tested in India.'));
      assert.ok(/<img\s+src="https:\/\/www\.craftolearn\.in\/images\/esp32-nodemcu\.jpg"/i.test(prodHtml));
      assert.ok(prodHtml.includes('"@type":"Product"'));
      assert.ok(prodHtml.includes('"priceCurrency":"INR"'));
      assert.ok(prodHtml.includes('"price":499'));
      assert.ok(!prodHtml.includes('aggregateRating'));
      assert.ok(!prodHtml.includes('"gtin"'));
      assert.ok(prodHtml.includes('href="/parts"'));
      assert.ok(prodHtml.includes('href="/product/arduino-uno-r3-microcontroller-board"'));

      // 2. Old project alias redirects 301 -> canonical /product/<kit-slug>
      const projAliasRedirect = await fetch(`${base}/projects/smart-auto-plant-watering`, {
        redirect: 'manual',
      });
      assert.equal(projAliasRedirect.status, 301);
      assert.equal(projAliasRedirect.headers.get('location'), '/product/smart-auto-plant-watering-system-kit');

      // Canonical kit slug under /projects/ also permanently redirects 301 -> /product/<kit-slug>
      const projRes = await fetch(`${base}/projects/smart-auto-plant-watering-system-kit?utm_source=ig`, {
        redirect: 'manual',
      });
      assert.equal(projRes.status, 301);
      assert.equal(
        projRes.headers.get('location'),
        '/product/smart-auto-plant-watering-system-kit?utm_source=ig'
      );

      // 3. Invalid product & project slugs -> real HTTP 404 with noindex, nofollow
      const badProd = await fetch(`${base}/product/does-not-exist-xyz`);
      assert.equal(badProd.status, 404);
      const badProdHtml = await badProd.text();
      assert.ok(badProdHtml.includes('content="noindex, nofollow"'));

      const badProj = await fetch(`${base}/projects/does-not-exist-xyz`);
      assert.equal(badProj.status, 404);
      const badProjHtml = await badProj.text();
      assert.ok(badProjHtml.includes('content="noindex, nofollow"'));

      // 4. /products/:slug -> 301 /product/:slug stays intact
      const legacyRedirect = await fetch(`${base}/products/esp32-nodemcu-development-board-2`, {
        redirect: 'manual',
      });
      assert.equal(legacyRedirect.status, 301);
      assert.equal(legacyRedirect.headers.get('location'), '/product/esp32-nodemcu-development-board-2');

      // 5. 24-char hex ID and uppercase slug -> 301 to canonical /product/ slug
      const idRedirect = await fetch(`${base}/product/675f1a2b3c4d5e6f7a8b9c01`, {
        redirect: 'manual',
      });
      assert.equal(idRedirect.status, 301);
      assert.equal(idRedirect.headers.get('location'), '/product/esp32-nodemcu-development-board-2');

      const caseRedirect = await fetch(`${base}/projects/Smart-Auto-Plant-Watering`, {
        redirect: 'manual',
      });
      assert.equal(caseRedirect.status, 301);
      assert.equal(caseRedirect.headers.get('location'), '/product/smart-auto-plant-watering-system-kit');

      // 6. Sitemap lists kits ONCE under /product/ (never duplicated under /projects/)
      const sitemapRes = await fetch(`${base}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/product/esp32-nodemcu-development-board-2</loc>'));
      assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/product/arduino-uno-r3-microcontroller-board</loc>'));
      assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit</loc>'));
      assert.ok(!sitemapXml.includes('<loc>https://www.craftolearn.in/projects/smart-auto-plant-watering-system-kit</loc>'));
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('resolves all 7 canonical sitemap URLs (5 products + 2 projects) from mismatched live DB slugs via Supabase path', async () => {
    const { createApp } = await import('../server');

    const dbProducts = [
      {
        id: '675f10000000000000000001',
        slug: 'smart-ultrasonic-parking-assistant',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        status: 'published',
        price: 1199,
        stock: 6,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          productType: 'kit',
          shortDescription: 'Arduino Uno ultrasonic parking distance sensor kit with 5-Step Learn guide.',
          thumbnail: '/images/parking-kit.jpg',
        },
      },
      {
        id: '675f10000000000000000002',
        slug: 'smart-auto-plant-watering-kit',
        name: 'Smart Auto Plant Watering System Kit',
        status: 'published',
        price: 999,
        stock: 4,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          productType: 'kit',
          currency: 'INR',
          shortDescription: 'ESP32 automatic plant watering kit with live web dashboard.',
          thumbnail: '/images/plant-kit.jpg',
        },
      },
      {
        id: '675f10000000000000000003',
        slug: 'arduino-uno-r3',
        name: 'Arduino Uno R3 Microcontroller Board',
        status: 'published',
        price: 399,
        stock: 15,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          productType: 'part',
          shortDescription: 'Tested ATmega328P Arduino Uno R3 board for student projects.',
          thumbnail: '/images/uno-r3.jpg',
        },
      },
      {
        id: '675f10000000000000000004',
        slug: 'arduino-mega-2560',
        name: 'Arduino Mega 2560 Prototyping Board',
        status: 'published',
        price: 1299,
        stock: 8,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          productType: 'part',
          shortDescription: 'Arduino Mega 2560 R3 board with 54 digital I/O pins.',
          thumbnail: '/images/mega-2560.jpg',
        },
      },
      {
        id: '675f10000000000000000005',
        slug: 'esp32-devkit-v1',
        name: 'ESP32 NodeMCU Development Board',
        status: 'published',
        price: 499,
        stock: 10,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          productType: 'part',
          shortDescription: 'Dual-core WiFi + Bluetooth ESP32 dev board tested in India.',
          thumbnail: '/images/esp32.jpg',
        },
      },
    ];

    const dbProjects = [
      {
        id: 'proj-01',
        slug: 'smart-ultrasonic-parking-assistant',
        title: 'Smart Ultrasonic Parking Assistant',
        status: 'published',
        category: 'Arduino',
        difficulty: 'Beginner',
        price: 1199,
        stock: 6,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          shortDescription: 'Build a real ultrasonic parking assistant with Arduino Uno.',
          coverImage: '/images/parking-kit.jpg',
        },
      },
      {
        id: 'proj-02',
        slug: 'smart-auto-plant-watering-kit',
        title: 'Smart Auto Plant Watering System',
        status: 'published',
        category: 'IoT',
        difficulty: 'Intermediate',
        price: 999,
        stock: 4,
        updated_at: '2026-12-30T10:00:00Z',
        data: {
          shortDescription: 'Build an ESP32 auto plant watering system with web dashboard.',
          coverImage: '/images/plant-kit.jpg',
        },
      },
    ];

    const createMockDb = () => ({
      from: (table: string) => {
        const filters: Array<(row: any) => boolean> = [];
        const makeBuilder = () => ({
          select: () => makeBuilder(),
          eq: (col: string, val: any) => {
            if (col === 'data->>slug') {
              filters.push((r) => String(r.data?.slug ?? '') === String(val));
            } else {
              filters.push((r) => r[col] === val);
            }
            return makeBuilder();
          },
          ilike: (col: string, val: string) => {
            filters.push((r) => String(r[col] ?? '').toLowerCase() === String(val).toLowerCase());
            return makeBuilder();
          },
          limit: async () => {
            const source = table === 'products' ? dbProducts : table === 'projects' ? dbProjects : [];
            return { data: source.filter((r) => filters.every((fn) => fn(r))), error: null };
          },
          maybeSingle: async () => {
            const source = table === 'products' ? dbProducts : table === 'projects' ? dbProjects : [];
            const hit = source.find((r) => filters.every((fn) => fn(r))) || null;
            return { data: hit, error: null };
          },
        });
        return makeBuilder();
      },
    });

    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoSupabaseOverride: createMockDb(),
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}`;

      const expectedProducts = [
        { urlSlug: 'smart-ultrasonic-parking-assistant-arduino-uno', dbSlug: 'smart-ultrasonic-parking-assistant', price: '1199' },
        { urlSlug: 'smart-auto-plant-watering-system-kit', dbSlug: 'smart-auto-plant-watering-kit', price: '999' },
        { urlSlug: 'arduino-uno-r3-microcontroller-board', dbSlug: 'arduino-uno-r3', price: '399' },
        { urlSlug: 'arduino-mega-2560-prototyping-board', dbSlug: 'arduino-mega-2560', price: '1299' },
        { urlSlug: 'esp32-nodemcu-development-board-2', dbSlug: 'esp32-devkit-v1', price: '499' },
      ];
      const expectedProjects = [
        { urlSlug: 'smart-ultrasonic-parking-assistant-arduino-uno', dbSlug: 'smart-ultrasonic-parking-assistant', price: '1199' },
        { urlSlug: 'smart-auto-plant-watering-system-kit', dbSlug: 'smart-auto-plant-watering-kit', price: '999' },
      ];

      for (const item of expectedProducts) {
        const res = await fetch(`${base}/product/${item.urlSlug}`);
        assert.equal(res.status, 200, `Expected 200 for /product/${item.urlSlug}`);
        const html = await res.text();
        assert.ok(html.includes(`<link rel="canonical" href="https://www.craftolearn.in/product/${item.urlSlug}" />`));
        assert.ok(/<meta\s+name="robots"\s+content="index, follow/i.test(html));
        assert.ok(!/content="noindex/i.test(html));
        assert.ok(html.includes(`"price":${item.price}`));
        assert.ok(/<img\s+src="https:\/\/www\.craftolearn\.in\/images\//i.test(html));

        const rootMatch = html.match(/<div id="root">([\s\S]*)<\/div>\s*(?:<script|<\/body>)/i);
        assert.ok(rootMatch, `Expected rendered root body for /product/${item.urlSlug}`);
        const rootBody = rootMatch[1];
        assert.ok(/<h1>[^<]+<\/h1>/i.test(rootBody), `Expected <h1> in root body for /product/${item.urlSlug}`);
        const expectedFormattedPrice = `₹${Number(item.price).toLocaleString('en-IN')}`;
        assert.ok(rootBody.includes(expectedFormattedPrice), `Expected ${expectedFormattedPrice} in root body for /product/${item.urlSlug}`);
        assert.ok(!/\bINR\b/.test(rootBody), `Visible SSR root body must not contain "INR" for /product/${item.urlSlug}`);
        const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
        assert.ok(titleMatch && !/\bINR\b/.test(titleMatch[1]), `Title must not contain visible "INR" for /product/${item.urlSlug}`);
        const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
        assert.ok(descMatch && !/\bINR\b/.test(descMatch[1]), `Meta description must not contain visible "INR" for /product/${item.urlSlug}`);
        assert.ok(html.includes('"priceCurrency":"INR"'), 'JSON-LD schema must keep ISO priceCurrency INR');
        assert.ok(html.includes('<meta property="product:price:currency" content="INR" />'), 'OG commerce meta must keep ISO currency INR');
        assert.ok(/<img\s+src="/i.test(rootBody), `Expected <img> in root body for /product/${item.urlSlug}`);
        assert.ok(/<a\s+href="\/(?:parts|kits|shop)"/i.test(rootBody), `Expected internal links in root body for /product/${item.urlSlug}`);
        assert.ok(!/product not found/i.test(rootBody), `SSR body must NEVER say Product not found for /product/${item.urlSlug}`);

        const entityMatch = html.match(/<script id="cl-ssr-entity" type="application\/json">([\s\S]*?)<\/script>/i);
        assert.ok(entityMatch, `Expected cl-ssr-entity payload for /product/${item.urlSlug}`);
        const entityPayload = JSON.parse(entityMatch[1].replace(/\\u003c/g, '<'));
        assert.equal(entityPayload.kind, 'product');
        assert.equal(entityPayload.canonicalSlug, item.urlSlug);
        assert.equal(String(entityPayload.entity.price), item.price);
        assert.equal(entityPayload.entity.currency, '₹', `SSR entity currency must normalize to ₹ for /product/${item.urlSlug}`);
        assert.ok(Array.isArray(entityPayload.entity.specs) && entityPayload.entity.specs.every((s: unknown) => typeof s === 'string'), `SSR entity specs must be string[] for /product/${item.urlSlug}`);
        assert.ok(Array.isArray(entityPayload.entity.includedItems) && entityPayload.entity.includedItems.every((s: unknown) => typeof s === 'string'), `SSR entity includedItems must be string[] for /product/${item.urlSlug}`);
        assert.ok(Array.isArray(entityPayload.entity.learningOutcomes) && entityPayload.entity.learningOutcomes.every((s: unknown) => typeof s === 'string'), `SSR entity learningOutcomes must be string[] for /product/${item.urlSlug}`);
        assert.ok(Array.isArray(entityPayload.entity.images) && entityPayload.entity.images.every((s: unknown) => typeof s === 'string' && s.trim().length > 0), `SSR entity images must be non-empty string[] for /product/${item.urlSlug}`);

        const aliasRes = await fetch(`${base}/product/${item.dbSlug}`, { redirect: 'manual' });
        assert.equal(aliasRes.status, 301, `Expected 301 for DB slug /product/${item.dbSlug}`);
        assert.equal(aliasRes.headers.get('location'), `/product/${item.urlSlug}`);
      }

      for (const item of expectedProjects) {
        const res = await fetch(`${base}/projects/${item.urlSlug}`, { redirect: 'manual' });
        assert.equal(res.status, 301, `Expected 301 redirect from /projects/${item.urlSlug} to canonical /product/${item.urlSlug}`);
        assert.equal(res.headers.get('location'), `/product/${item.urlSlug}`);

        const aliasRes = await fetch(`${base}/projects/${item.dbSlug}`, { redirect: 'manual' });
        assert.equal(aliasRes.status, 301, `Expected 301 for DB slug /projects/${item.dbSlug}`);
        assert.equal(aliasRes.headers.get('location'), `/product/${item.urlSlug}`);
      }

      // Invalid slug still returns real 404 with noindex, nofollow and no SSR entity
      const badRes = await fetch(`${base}/product/does-not-exist-real-404`);
      assert.equal(badRes.status, 404);
      const badHtml = await badRes.text();
      assert.ok(badHtml.includes('content="noindex, nofollow"'));
      assert.ok(badHtml.includes('Product Not Found'));
      assert.ok(!badHtml.includes('id="cl-ssr-entity"'));

      // Sitemap emits canonical /product/ URLs once and omits duplicate /projects/ kit URLs (and legacy DB aliases)
      const smRes = await fetch(`${base}/sitemap.xml`);
      assert.equal(smRes.status, 200);
      const smXml = await smRes.text();
      for (const item of expectedProducts) {
        assert.ok(smXml.includes(`<loc>https://www.craftolearn.in/product/${item.urlSlug}</loc>`));
      }
      for (const item of expectedProjects) {
        assert.ok(!smXml.includes(`<loc>https://www.craftolearn.in/projects/${item.urlSlug}</loc>`), `Sitemap must not duplicate kit at /projects/${item.urlSlug}`);
      }
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('returns HTTP 503 with Retry-After and NO noindex on DB error/timeout', async () => {
    const { createApp } = await import('../server');
    const failingDb = {
      from: () => {
        const makeBuilder = () => ({
          select: () => makeBuilder(),
          eq: () => makeBuilder(),
          ilike: () => makeBuilder(),
          limit: async () => ({
            data: null,
            error: { code: '57014', message: 'canceling statement due to statement timeout' },
          }),
          maybeSingle: async () => ({
            data: null,
            error: { code: '57014', message: 'canceling statement due to statement timeout' },
          }),
        });
        return makeBuilder();
      },
    };

    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoSupabaseOverride: failingDb,
    });

    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}`;

      const prodRes = await fetch(`${base}/product/smart-ultrasonic-parking-assistant-arduino-uno`);
      assert.equal(prodRes.status, 503);
      assert.equal(prodRes.headers.get('retry-after'), '300');
      const prodHtml = await prodRes.text();
      assert.ok(!/noindex/i.test(prodHtml), '503 response must NEVER emit noindex');
      assert.ok(!prodHtml.includes('Product Not Found'));
      assert.ok(prodHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/product/smart-ultrasonic-parking-assistant-arduino-uno" />'));

      const projRes = await fetch(`${base}/projects/smart-auto-plant-watering-system-kit`);
      assert.equal(projRes.status, 503);
      assert.equal(projRes.headers.get('retry-after'), '300');
      const projHtml = await projRes.text();
      assert.ok(!/noindex/i.test(projHtml), '503 response must NEVER emit noindex');
      assert.ok(!projHtml.includes('Project Not Found'));
      assert.ok(projHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit" />'));
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('guards client applyRouteSeo from clobbering SSR meta on detail routes and marks missing items noindex', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

    const seoManagerSrc = read('src/utils/seoManager.ts');
    assert.ok(seoManagerSrc.includes('isDynamicDetailRoute'));
    assert.ok(seoManagerSrc.includes('/^\\/(?:product|products|projects|guides)\\/[^/]+$/'));

    const prodPageSrc = read('src/pages/ProductDetailPage.tsx');
    assert.ok(prodPageSrc.includes("title = 'Product Not Found'") || prodPageSrc.includes("'Product Not Found | CraftoLearn'"));
    assert.ok(prodPageSrc.includes("robotsDirective: 'noindex, nofollow'"));

    const projPageSrc = read('src/pages/ProjectDetailPage.tsx');
    assert.ok(projPageSrc.includes("'Project Not Found | CraftoLearn'"));
    assert.ok(projPageSrc.includes("robotsDirective: 'noindex, nofollow'"));
  });
});

describe('Merchant feed & Image/LCP audit regression checks', () => {
  it('maps concept part SVGs to PNGs, rejects SVG fallback URLs, requires stock > 0, and includes all 45 published items', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const {
      buildGoogleMerchantXml,
      buildOpenAiProductsJson,
      resolveMerchantFeedImageUrl,
    } = await import('../server/lib/seoHtml');
    const { CONCEPT_PARTS_MANIFEST } = await import('../src/config/conceptPartsManifest');

    assert.equal(
      resolveMerchantFeedImageUrl('https://www.craftolearn.in', '/assets/parts/esp32-cam.svg'),
      'https://www.craftolearn.in/assets/parts/esp32-cam.png'
    );
    assert.equal(
      resolveMerchantFeedImageUrl(
        'https://www.craftolearn.in',
        'https://www.craftolearn.in/assets/parts/dht11-sensor.svg'
      ),
      'https://www.craftolearn.in/assets/parts/dht11-sensor.png'
    );
    assert.equal(
      resolveMerchantFeedImageUrl('https://www.craftolearn.in', '/brand/logo-mark.svg'),
      'https://www.craftolearn.in/brand/og-cover.png'
    );
    assert.equal(
      resolveMerchantFeedImageUrl('https://www.craftolearn.in', 'https://cdn.example.com/item.svg'),
      'https://www.craftolearn.in/brand/og-cover.png'
    );

    const catalog45 = [
      {
        id: 'kit-1',
        slug: 'smart-ultrasonic-parking-assistant-arduino-uno',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        productType: 'kit' as const,
        price: 1199,
        stock: 5,
        status: 'published',
        image: '/images/parking-kit.jpg',
      },
      {
        id: 'kit-2',
        slug: 'smart-auto-plant-watering-system-kit',
        name: 'Smart Auto Plant Watering Kit',
        productType: 'kit' as const,
        price: 999,
        stock: 3,
        status: 'published',
        image: '/images/plant-kit.jpg',
      },
      {
        id: 'part-uno',
        slug: 'arduino-uno-r3-microcontroller-board',
        name: 'Arduino Uno R3',
        productType: 'part' as const,
        price: 399,
        stock: 0,
        status: 'published',
        image: '/images/uno.jpg',
      },
      {
        id: 'part-mega',
        slug: 'arduino-mega-2560-prototyping-board',
        name: 'Arduino Mega 2560',
        productType: 'part' as const,
        price: 1299,
        stock: undefined,
        status: 'published',
        image: '/brand/logo-mark.svg',
      },
      {
        id: 'part-esp32',
        slug: 'esp32-nodemcu-development-board-2',
        name: 'ESP32 NodeMCU',
        productType: 'part' as const,
        price: 499,
        stock: 10,
        status: 'published',
        image: '/images/esp32.jpg',
      },
      ...CONCEPT_PARTS_MANIFEST.map((entry, idx) => ({
        id: `concept-${idx + 1}`,
        slug: entry.slug,
        name: entry.name,
        productType: 'part' as const,
        price: 199,
        stock: entry.stock,
        status: 'published',
        image: entry.imageUrl,
      })),
    ];
    assert.equal(catalog45.length, 45);

    const xml = buildGoogleMerchantXml(catalog45, { shippingScope: 'PAN_INDIA' });
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    assert.equal(itemMatches.length, 45, 'Merchant XML must include all 45 published products');
    assert.ok(!/<g:image_link>[^<]*\.svg<\/g:image_link>/i.test(xml), 'Merchant XML must never emit SVG image_link');
    assert.ok(xml.includes('<g:image_link>https://www.craftolearn.in/assets/parts/arduino-nano-r3-ch340.png</g:image_link>'));
    assert.ok(xml.includes('<g:image_link>https://www.craftolearn.in/assets/parts/esp32-cam.png</g:image_link>'));
    assert.ok(!/\/assets\/(?:concept|aistudio)\//i.test(xml), 'Merchant XML must never emit deleted /assets/concept or /assets/aistudio URLs');
    assert.ok(xml.includes('<g:brand>CraftoLearn</g:brand>'));
    assert.ok(xml.includes('<g:identifier_exists>no</g:identifier_exists>'));
    assert.ok(!xml.includes('<g:gtin>'));
    assert.ok(!/rating/i.test(xml));
    assert.ok(xml.includes('<g:price>0.00 INR</g:price>'));
    assert.ok(xml.includes('<g:price>49.00 INR</g:price>'));

    // Stock 0 and undefined must both be out_of_stock
    const unoItem = itemMatches.find((m) => m.includes('arduino-uno-r3-microcontroller-board'))!;
    assert.ok(unoItem.includes('<g:availability>out_of_stock</g:availability>'));
    const megaItem = itemMatches.find((m) => m.includes('arduino-mega-2560-prototyping-board'))!;
    assert.ok(megaItem.includes('<g:availability>out_of_stock</g:availability>'));
    assert.ok(megaItem.includes('<g:image_link>https://www.craftolearn.in/brand/og-cover.png</g:image_link>'));
    const espItem = itemMatches.find((m) => m.includes('esp32-nodemcu-development-board-2'))!;
    assert.ok(espItem.includes('<g:availability>in_stock</g:availability>'));

    const catalogMediaUrl = 'https://xyz.supabase.co/storage/v1/object/public/catalog-media/esp32-cam.jpg';
    assert.equal(
      resolveMerchantFeedImageUrl('https://www.craftolearn.in', catalogMediaUrl),
      catalogMediaUrl
    );

    const oai = buildOpenAiProductsJson(catalog45, { shippingScope: 'PAN_INDIA' });
    assert.equal(oai.length, 45);
    assert.ok(oai.every((i) => !/\.svg(?:[?#]|$)/i.test(i.image_url)), 'OpenAI feed must never emit SVG image_url');
    assert.ok(oai.every((i) => !/\/assets\/(?:concept|aistudio)\//i.test(i.image_url)), 'OpenAI feed must never emit deleted /assets/concept or /assets/aistudio URLs');
    assert.equal(oai.find((i) => i.url.includes('arduino-mega-2560'))?.availability, 'out_of_stock');

    // Every concept part PNG must exist on disk with valid PNG signature
    const partsDir = path.join(process.cwd(), 'public', 'assets', 'parts');
    for (const entry of CONCEPT_PARTS_MANIFEST) {
      const pngPath = path.join(partsDir, `${entry.slug}.png`);
      assert.ok(fs.existsSync(pngPath), `Missing Merchant PNG fallback: ${entry.slug}.png`);
      const header = fs.readFileSync(pngPath).subarray(0, 8);
      assert.deepEqual(
        [...header],
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        `${entry.slug}.png must be a valid PNG file`
      );
    }
  });
});

describe('Vercel ESM import graph & robots/sitemap/feed endpoints', () => {
  it('uses explicit .js/.mjs/.cjs/.json extensions on every relative value import reachable from api/index.ts and server.ts', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();
    const visited = new Set<string>();
    const violations: string[] = [];

    const resolveTarget = (fromFile: string, spec: string): string | null => {
      const base = path.resolve(path.dirname(fromFile), spec);
      const candidates = [
        base,
        base.replace(/\.js$/, '.ts'),
        base.replace(/\.js$/, '.tsx'),
        `${base}.ts`,
        `${base}.tsx`,
        `${base}.js`,
        path.join(base, 'index.ts'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      }
      return null;
    };

    const walk = (file: string) => {
      if (visited.has(file)) return;
      visited.add(file);
      const src = fs.readFileSync(file, 'utf8');
      const importRe =
        /(?:import|export)\s+(?!type\s)[\s\S]*?\s+from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g;
      let match: RegExpExecArray | null;
      while ((match = importRe.exec(src)) !== null) {
        const spec = match[1] || match[2];
        const rel = path.relative(root, file);
        if (!/\.(js|mjs|cjs|json)$/.test(spec)) {
          violations.push(`${rel} -> "${spec}" (missing explicit .js extension for Node ESM)`);
        }
        const target = resolveTarget(file, spec);
        if (!target) {
          violations.push(`${rel} -> "${spec}" (unresolved target)`);
        } else {
          walk(target);
        }
      }
    };

    walk(path.join(root, 'api/index.ts'));
    walk(path.join(root, 'server.ts'));

    assert.ok(visited.size >= 40, `Expected full server graph scan, scanned ${visited.size} files`);
    assert.deepEqual(violations, []);
  });

  it('generates valid robots.txt and sitemap.xml and serves /robots.txt, /sitemap.xml, and merchant feed HTTP 200', async () => {
    const { buildRobotsTxt, buildSitemapXml } = await import('../server/lib/seoHtml.js');

    const robotsText = buildRobotsTxt('https://www.craftolearn.in');
    assert.ok(robotsText.includes('User-agent: *'));
    assert.ok(robotsText.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));

    const sitemapXml = buildSitemapXml({
      baseUrl: 'https://www.craftolearn.in',
      products: [{ slug: 'smart-auto-plant-watering-system-kit', title: 'Smart Auto Plant Watering System Kit' }],
      projects: [{ slug: 'smart-auto-plant-watering-system-kit', title: 'Smart Auto Plant Watering System Kit' }],
      guides: [{ slug: 'smart-auto-plant-watering-system-kit', title: 'Smart Auto Plant Watering System Kit' }],
      activeCategoryPaths: ['/kits/arduino', '/parts/sensors'],
      hasGuides: true,
    });
    assert.ok(sitemapXml.includes('<urlset'));
    assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://www.craftolearn.in/guides/arduino-uno-vs-esp32-which-kit-to-buy</loc>'));

    const { createApp } = await import('../server.js');
    const app = createApp();
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as { port: number };
      const base = `http://127.0.0.1:${addr.port}`;

      const robotsRes = await fetch(`${base}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      assert.match(robotsRes.headers.get('content-type') || '', /text\/plain/i);
      const robotsBody = await robotsRes.text();
      assert.ok(robotsBody.includes('User-agent: *'));
      assert.ok(robotsBody.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));

      const sitemapRes = await fetch(`${base}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      assert.match(sitemapRes.headers.get('content-type') || '', /xml/i);
      const sitemapBody = await sitemapRes.text();
      assert.ok(sitemapBody.includes('<urlset'));
      assert.ok(sitemapBody.includes('<loc>https://www.craftolearn.in/guides/arduino-uno-vs-esp32-which-kit-to-buy</loc>'));

      const feedRes = await fetch(`${base}/api/feeds/google-merchant.xml`);
      assert.equal(feedRes.status, 200);
      assert.match(feedRes.headers.get('content-type') || '', /xml/i);
      const feedBody = await feedRes.text();
      assert.ok(feedBody.includes('<rss'));
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});

describe('Crafto Learn SEO brand alignment', () => {
  it('includes Crafto Learn and CraftoLearn by Origlena in JSON-LD alternateName, homepage meta, and About copy', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { buildOnlineStoreEntity, STATIC_PAGE_META_MAP } = await import('../server/lib/seoHtml.js');

    const org = buildOnlineStoreEntity() as { alternateName?: string[] };
    assert.ok(Array.isArray(org.alternateName));
    assert.ok(org.alternateName.includes('Crafto Learn'));
    assert.ok(org.alternateName.includes('CraftoLearn by Origlena'));

    const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
    assert.match(indexHtml, /<title>CraftoLearn — /);
    assert.match(indexHtml, /<meta name="description" content="[^"]*Crafto Learn[^"]*"/);
    assert.match(indexHtml, /"Crafto Learn"/);
    assert.match(indexHtml, /"CraftoLearn by Origlena"/);

    const homePreset = STATIC_PAGE_META_MAP['/'];
    assert.ok(homePreset?.description.includes('Crafto Learn'));
    assert.ok(homePreset?.title.startsWith('CraftoLearn'));

    const aboutSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'AboutPage.tsx'), 'utf8');
    assert.ok(aboutSrc.includes('CraftoLearn (Crafto Learn) by Origlena'));
  });
});

describe('8-item SEO & storefront consistency updates', () => {
  it('redirects /projects/:kit-slug to /product/:kit-slug with query string, serves SSR policies & FAQ, emits complete 45-item kits-first /shop ItemList, and renders homepage SSR cards', async () => {
    const { createApp } = await import('../server.js');
    const mockProducts = [
      ...Array.from({ length: 43 }, (_, idx) => ({
        id: `part-${idx + 1}`,
        slug: `test-part-${idx + 1}`,
        name: `Test Part ${idx + 1}`,
        productType: 'part' as const,
        category: 'Sensors',
        price: 100 + idx,
        stock: 5,
        status: 'published',
      })),
      {
        id: 'kit-plant',
        slug: 'smart-auto-plant-watering-system-kit',
        name: 'Smart Auto Plant Watering System Kit',
        productType: 'kit' as const,
        category: 'ESP32 & IoT Kits',
        price: 999,
        stock: 5,
        status: 'published',
        image: 'https://www.craftolearn.in/brand/og-cover.png',
      },
      {
        id: 'kit-parking',
        slug: 'smart-ultrasonic-parking-assistant-arduino-uno',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        productType: 'kit' as const,
        category: 'Arduino Kits',
        price: 1199,
        stock: 4,
        status: 'published',
        image: 'https://www.craftolearn.in/brand/og-cover.png',
      },
    ];
    const mockProjects = [
      {
        id: 'proj-plant',
        slug: 'smart-auto-plant-watering-system-kit',
        title: 'Smart Auto Plant Watering System Kit',
        price: 999,
      },
      {
        id: 'proj-parking',
        slug: 'smart-ultrasonic-parking-assistant-arduino-uno',
        title: 'Smart Ultrasonic Parking Assistant Kit',
        price: 1199,
      },
    ];

    const app = createApp({
      enableHtmlMetaRoutes: true,
      htmlTemplate: '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>',
      seoCatalogFetcher: async () => ({
        products: mockProducts as any,
        projects: mockProjects as any,
      }),
    });
    const srv = app.listen(0);
    const addr = srv.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Both kit URLs under /projects/ redirect 301 -> /product/ preserving query strings
      const r1 = await fetch(`${base}/projects/smart-auto-plant-watering-system-kit?utm_source=test`, {
        redirect: 'manual',
      });
      assert.equal(r1.status, 301);
      assert.equal(r1.headers.get('location'), '/product/smart-auto-plant-watering-system-kit?utm_source=test');

      const r2 = await fetch(`${base}/projects/smart-ultrasonic-parking-assistant-arduino-uno?ref=abc`, {
        redirect: 'manual',
      });
      assert.equal(r2.status, 301);
      assert.equal(r2.headers.get('location'), '/product/smart-ultrasonic-parking-assistant-arduino-uno?ref=abc');

      // 2. Sitemap lists kits only under /product/, never under /projects/
      const sitemapXml = await (await fetch(`${base}/sitemap.xml`)).text();
      assert.ok(sitemapXml.includes('/product/smart-auto-plant-watering-system-kit'));
      assert.ok(sitemapXml.includes('/product/smart-ultrasonic-parking-assistant-arduino-uno'));
      assert.ok(!sitemapXml.includes('/projects/smart-auto-plant-watering-system-kit'));
      assert.ok(!sitemapXml.includes('/projects/smart-ultrasonic-parking-assistant-arduino-uno'));

      // 3. /shipping, /returns, /contact, /faq SSR contain complete visible confirmed content & zero unconfirmed claims
      for (const route of ['/shipping', '/returns', '/contact', '/faq']) {
        const res = await fetch(`${base}${route}`);
        assert.equal(res.status, 200);
        const html = await res.text();
        assert.ok(html.includes('craftolearn@gmail.com'), `${route} SSR must include craftolearn@gmail.com`);
        assert.ok(!/5–7 business days after approval|9:00 AM|4 business hours|Unopened and unused|Registered Office/i.test(html), `${route} SSR must not include unconfirmed policy claims`);
      }
      const shippingHtml = await (await fetch(`${base}/shipping`)).text();
      assert.ok(shippingHtml.includes('₹49') && shippingHtml.includes('₹999') && shippingHtml.includes('1–2 business days') && shippingHtml.includes('3–7 business days'));
      const returnsHtml = await (await fetch(`${base}/returns`)).text();
      assert.ok(returnsHtml.includes('7-day') || returnsHtml.includes('7-Day'));
      assert.ok(returnsHtml.includes('Instant UPI only'));
      const faqHtml = await (await fetch(`${base}/faq`)).text();
      assert.ok(faqHtml.includes('FAQPage'));
      assert.ok(/ESP32/i.test(faqHtml));
      assert.ok(/no level shifting|without level shifting/i.test(faqHtml));

      // 4. /shop SSR ItemList includes ALL 45 catalog items, with kits first
      const shopHtml = await (await fetch(`${base}/shop`)).text();
      const schemaMatch = shopHtml.match(/<script id="craftolearn-page-schema"[^>]*>([\s\S]*?)<\/script>/);
      assert.ok(schemaMatch, '/shop must emit JSON-LD schema');
      const parsed = JSON.parse(schemaMatch![1].replace(/\\u003c/g, '<'));
      const itemListNode = (parsed['@graph'] || []).find((n: any) => n['@type'] === 'ItemList');
      assert.ok(itemListNode, '/shop must include ItemList');
      assert.equal(itemListNode.numberOfItems, 45);
      assert.equal(itemListNode.itemListElement.length, 45);
      assert.equal(itemListNode.itemListElement[0].url, 'https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit');
      assert.equal(itemListNode.itemListElement[1].url, 'https://www.craftolearn.in/product/smart-ultrasonic-parking-assistant-arduino-uno');

      // 5. Homepage SSR renders visible product/kit cards with name, price, and /product/ CTA link
      const homeHtml = await (await fetch(`${base}/`)).text();
      assert.ok(homeHtml.includes('<article'));
      assert.ok(homeHtml.includes('Smart Auto Plant Watering System Kit'));
      assert.ok(homeHtml.includes('₹999'));
      assert.ok(homeHtml.includes('href="/product/smart-auto-plant-watering-system-kit"'));
      assert.ok(homeHtml.includes('View Kit'));
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('SEO audit & consistency regression checks (2027-01-02)', () => {
  it('enforces canonical/OG/Twitter tags, Organization alternateName+sameAs, /parts intent, /shop?q= noindex, no fake rating/GTIN/MPN, FAQ parity, sitemap, robots, and llms.txt', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const { createApp } = await import('../server');
    const { DEFAULT_SERVER_FAQS, buildServerProductStructuredData } = await import('../server/lib/seoHtml');
    const { SEO_COMPARISON_GUIDES } = await import('../src/config/seoComparisonGuides');

    const mockProducts = [
      {
        id: 'p-plant',
        slug: 'smart-auto-plant-watering-system-kit',
        name: 'Smart Auto Plant Watering System Kit',
        productType: 'kit' as const,
        category: 'ESP32 & IoT Kits',
        price: 999,
        stock: 5,
        status: 'published',
        shortDescription: 'ESP32 auto plant watering kit.',
        image: 'https://www.craftolearn.in/brand/og-cover.png',
      },
      {
        id: 'p-uno',
        slug: 'arduino-uno-r3-microcontroller-board',
        name: 'Arduino Uno R3',
        productType: 'part' as const,
        category: 'Microcontrollers',
        price: 399,
        stock: 10,
        status: 'published',
        shortDescription: 'Bench-tested Arduino Uno R3 board.',
        image: 'https://www.craftolearn.in/brand/og-cover.png',
      },
    ];

    const app = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({
        products: mockProducts,
        projects: [
          {
            id: 'proj-plant',
            slug: 'smart-auto-plant-watering-system-kit',
            title: 'Smart Auto Plant Watering System Kit',
            price: 999,
          },
        ],
      }),
    });

    const srv = app.listen(0);
    const addr = srv.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Canonical, OG, Twitter, Organization alternateName + sameAs on /
      const homeHtml = await (await fetch(`${base}/`)).text();
      assert.ok(homeHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/" />'));
      assert.ok(homeHtml.includes('<meta property="og:site_name" content="CraftoLearn" />'));
      assert.ok(homeHtml.includes('<meta property="og:locale" content="en_IN" />'));
      assert.ok(homeHtml.includes('<meta property="og:type" content="website" />'));
      assert.ok(/<meta property="og:image" content="https:\/\/www\.craftolearn\.in\//.test(homeHtml));
      assert.ok(homeHtml.includes('<meta name="twitter:card" content="summary_large_image" />'));
      const homeLdMatch = homeHtml.match(/<script id="craftolearn-page-schema"[^>]*>([\s\S]*?)<\/script>/);
      assert.ok(homeLdMatch);
      const homeLd = JSON.parse(homeLdMatch![1].replace(/\\u003c/g, '<'));
      const orgNode = (homeLd['@graph'] || []).find((n: any) => n['@type'] === 'OnlineStore' || n['@type'] === 'Organization');
      assert.ok(orgNode);
      assert.equal(orgNode.name, 'CraftoLearn');
      assert.ok(orgNode.alternateName.includes('Crafto Learn'));
      assert.ok(orgNode.alternateName.includes('CraftoLearn by Origlena'));
      assert.deepEqual(orgNode.sameAs, ['https://www.instagram.com/craftolearn']);

      // 2. /parts title & description reflect components, boards, and sensors on SSR & client
      const partsHtml = await (await fetch(`${base}/parts`)).text();
      assert.ok(partsHtml.includes('Electronic Components, Boards &amp; Sensors India | CraftoLearn'));
      const seoMgrSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'seoManager.ts'), 'utf8');
      assert.ok(seoMgrSrc.includes('Electronic Components, Boards & Sensors India | CraftoLearn'));
      assert.ok(seoMgrSrc.includes('const itemLimit = cleanPath === \'/shop\' ? rawItems.length : 20;'));

      // 3. /shop?q=esp32 emits noindex, follow while keeping clean /shop canonical
      const searchShopHtml = await (await fetch(`${base}/shop?q=esp32`)).text();
      assert.ok(searchShopHtml.includes('<meta name="robots" content="noindex, follow" />'));
      assert.ok(searchShopHtml.includes('<link rel="canonical" href="https://www.craftolearn.in/shop" />'));

      // 4. Product schema emits NO fake aggregateRating, review, GTIN, or MPN when absent
      const prodLd = buildServerProductStructuredData({
        name: 'Arduino Uno R3',
        description: 'Bench-tested Arduino Uno R3 board.',
        canonicalUrl: 'https://www.craftolearn.in/product/arduino-uno-r3-microcontroller-board',
        categoryLabel: 'Spare Parts',
        categoryPath: '/parts',
        sku: 'UNO-R3',
        price: 399,
        inStock: true,
      });
      const prodNode = ((prodLd['@graph'] as any[]) || []).find((n) => n['@type'] === 'Product');
      assert.ok(prodNode);
      assert.equal(prodNode.aggregateRating, undefined);
      assert.equal(prodNode.review, undefined);
      assert.equal(prodNode.gtin, undefined);
      assert.equal(prodNode.mpn, undefined);
      const projDetailSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'ProjectDetailPage.tsx'), 'utf8');
      assert.ok(!/mpn:\s*connectedProduct\?\.sku/.test(projDetailSrc), 'ProjectDetailPage must not fabricate mpn from sku/id');

      // 5. FAQPage schema matches visible FAQ items on SSR & client fallback
      const faqHtml = await (await fetch(`${base}/faq`)).text();
      const faqLdMatch = faqHtml.match(/<script id="craftolearn-page-schema"[^>]*>([\s\S]*?)<\/script>/);
      assert.ok(faqLdMatch);
      const faqLd = JSON.parse(faqLdMatch![1].replace(/\\u003c/g, '<'));
      assert.equal(faqLd['@type'], 'FAQPage');
      assert.equal(faqLd.mainEntity.length, DEFAULT_SERVER_FAQS.length);
      const faqPageSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'FaqPage.tsx'), 'utf8');
      for (const f of DEFAULT_SERVER_FAQS) {
        assert.ok(faqHtml.includes(f.question), `SSR /faq body must render "${f.question}"`);
        assert.ok(faqPageSrc.includes(f.question), `Client FaqPage fallback must include "${f.question}"`);
      }

      // 6. Sitemap excludes noindex & redirect duplicate routes; robots.txt includes sitemap line
      const sitemapXml = await (await fetch(`${base}/sitemap.xml`)).text();
      assert.ok(!sitemapXml.includes('/cart'));
      assert.ok(!sitemapXml.includes('/checkout'));
      assert.ok(!sitemapXml.includes('/admin'));
      assert.ok(!sitemapXml.includes('/feedback'));
      assert.ok(!sitemapXml.includes('/projects/smart-auto-plant-watering-system-kit'));
      const robotsTxt = await (await fetch(`${base}/robots.txt`)).text();
      assert.ok(robotsTxt.includes('Sitemap: https://www.craftolearn.in/sitemap.xml'));

      // 7. public/llms.txt uses canonical links including kits, boards, categories, and all 6 guides
      const llmsTxt = fs.readFileSync(path.join(process.cwd(), 'public', 'llms.txt'), 'utf8');
      assert.ok(llmsTxt.includes('Crafto Learn'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/product/smart-ultrasonic-parking-assistant-arduino-uno'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/product/arduino-uno-r3-microcontroller-board'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/parts/sensors'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/parts/motors-drivers'));
      assert.ok(llmsTxt.includes('https://www.craftolearn.in/parts/breadboards-wires'));
      assert.ok(!llmsTxt.includes('/kits/robotics'));
      assert.ok(!llmsTxt.includes('/parts/displays-modules'));
      for (const guide of SEO_COMPARISON_GUIDES) {
        assert.ok(llmsTxt.includes(`https://www.craftolearn.in${guide.path}`), `llms.txt must link ${guide.path}`);
      }

      // 8. Visible Breadcrumb nav exists on KitsPage, PartsPage, ShopPage, ProductDetailPage
      for (const file of ['KitsPage.tsx', 'PartsPage.tsx', 'ShopPage.tsx', 'ProductDetailPage.tsx']) {
        const src = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', file), 'utf8');
        assert.ok(src.includes('aria-label="Breadcrumb"'), `${file} must render visible Breadcrumb nav`);
      }
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('Support phone, certificate printing & guide language toggle', () => {
  it('exposes confirmed support phone +91 7679565807 as tel: link and in JSON-LD across client & SSR', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { buildOnlineStoreEntity, buildDynamicLlmsTxt } = await import('../server/lib/seoHtml');
    const { createApp } = await import('../server');

    const brandSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'config', 'brand.ts'), 'utf8');
    assert.ok(brandSrc.includes('+91 7679565807'));
    assert.ok(brandSrc.includes('export function getSupportPhoneHref'));
    assert.ok(!brandSrc.includes('const digits = BRAND.whatsappNumber || rawPhone'), 'Must not invent WhatsApp from voice phone');

    const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('"telephone": "+91 7679565807"'));

    const entity = buildOnlineStoreEntity('PAN_INDIA') as any;
    assert.equal(entity.telephone, '+91 7679565807');
    assert.equal(entity.contactPoint.telephone, '+91 7679565807');

    const llmsStatic = fs.readFileSync(path.join(process.cwd(), 'public', 'llms.txt'), 'utf8');
    assert.ok(llmsStatic.includes('Support Phone: +91 7679565807'));
    const llmsDyn = buildDynamicLlmsTxt({ products: [], projects: [], shippingScope: 'PAN_INDIA' });
    assert.ok(llmsDyn.includes('Support Phone: +91 7679565807'));

    for (const rel of [
      'src/components/common/Footer.tsx',
      'src/pages/ContactPage.tsx',
      'src/pages/ShippingPage.tsx',
      'src/pages/ReturnsPage.tsx',
      'src/pages/PrivacyPage.tsx',
      'src/pages/TermsPage.tsx',
      'src/pages/FaqPage.tsx',
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      assert.ok(src.includes('getSupportPhoneHref'), `${rel} must use getSupportPhoneHref()`);
      assert.ok(src.includes('BRAND.supportPhone'), `${rel} must display BRAND.supportPhone`);
    }

    const ssrApp = createApp({
      enableHtmlMetaRoutes: true,
      seoCatalogFetcher: async () => ({ products: [], projects: [] }),
    });
    const srv = ssrApp.listen(0);
    await new Promise<void>((resolve) => srv.once('listening', resolve));
    const port = (srv.address() as any).port;
    const base = `http://127.0.0.1:${port}`;
    try {
      for (const route of ['/contact', '/shipping', '/returns']) {
        const res = await fetch(`${base}${route}`);
        assert.equal(res.status, 200, `SSR ${route} must return 200`);
        const html = await res.text();
        assert.ok(html.includes('+91 7679565807'), `SSR ${route} must include +91 7679565807`);
        assert.ok(html.includes('href="tel:+917679565807"'), `SSR ${route} must include tel:+917679565807 link`);
        assert.ok(
          /"telephone"\s*:\s*"\+91 7679565807"/.test(html),
          `SSR ${route} JSON-LD must include contactPoint telephone`
        );
      }
      const faqRes = await fetch(`${base}/faq`);
      assert.equal(faqRes.status, 200, 'SSR /faq must return 200');
      const faqHtml = await faqRes.text();
      assert.ok(faqHtml.includes('+91 7679565807'), 'SSR /faq must include +91 7679565807');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('removes home-print/print-shop clutter and provides single gated Order Printed Certificate action with secondary Download PDF, centralized price constant, and honest WhatsApp confirmation', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const instructionsPath = path.join(
      process.cwd(),
      'src',
      'components',
      'certificate',
      'CertificatePrintInstructions.tsx'
    );
    assert.equal(fs.existsSync(instructionsPath), false, 'CertificatePrintInstructions.tsx must be deleted');

    const brandSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'config', 'brand.ts'), 'utf8');
    assert.ok(brandSrc.includes('export const PRINTED_CERTIFICATE_PRICE_INR = 149;'));
    assert.ok(brandSrc.includes('export const PRINTED_CERTIFICATE_PRICE_LABEL'));
    assert.ok(brandSrc.includes('export function getSupportWhatsAppHref'));

    const viewSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'CertificateViewPage.tsx'), 'utf8');
    assert.ok(viewSrc.includes('OrderPrintedCertificateButton'));
    assert.ok(viewSrc.includes('canOrderPrintedCertificate(certificate)'));
    assert.ok(viewSrc.includes('Download PDF'));
    assert.ok(!viewSrc.includes('Print Certificate'));
    assert.ok(!viewSrc.includes('CertificatePrintInstructions'));
    assert.ok(!viewSrc.includes('print shop'));
    assert.ok(!viewSrc.includes('window.print()'));
    assert.ok(viewSrc.includes("certificate.status === 'revoked'"));
    assert.ok(viewSrc.includes('if (error || !certificate)'));
    assert.ok(viewSrc.includes("isRevoked\n              ? 'bg-white border border-[#E5E7EB] rounded-xl p-2 sm:p-5 print:hidden'"), 'Revoked certificate must not be wrapped for print');

    const modalSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'certificate', 'CertificateModal.tsx'), 'utf8');
    assert.ok(modalSrc.includes('OrderPrintedCertificateButton'));
    assert.ok(modalSrc.includes('canOrderPrintedCertificate(certificate)'));
    assert.ok(modalSrc.includes('Download PDF'));
    assert.ok(!modalSrc.includes('Print Certificate'));
    assert.ok(!modalSrc.includes('CertificatePrintInstructions'));
    assert.ok(!modalSrc.includes('print shop'));
    assert.ok(!modalSrc.includes('window.print()'));
    assert.ok(modalSrc.includes('certificate-modal-backdrop'));
    assert.ok(modalSrc.includes('print:backdrop-blur-none'));
    assert.ok(modalSrc.includes("certificate.status === 'revoked'"));
    assert.ok(modalSrc.includes('if (!isOpen || !certificate) return null'));
    assert.ok(modalSrc.includes("isRevoked\n              ? 'p-2 sm:p-5 md:p-6 bg-[#F7F7F5] print:hidden'"), 'Revoked modal certificate must not be wrapped for print');

    const orderComponentSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'certificate', 'OrderPrintedCertificate.tsx'),
      'utf8'
    );
    assert.ok(orderComponentSrc.includes('Order Printed Certificate'));
    assert.ok(orderComponentSrc.includes('canOrderPrintedCertificate(certificate)'));
    assert.ok(orderComponentSrc.includes('PRINTED_CERTIFICATE_PRICE_LABEL'));
    assert.ok(!/\b149\b/.test(orderComponentSrc), 'OrderPrintedCertificate.tsx must not hardcode 149');
    assert.ok(orderComponentSrc.includes('We will print your certificate and send it to your address.'));
    assert.ok(orderComponentSrc.includes('Order details prepared in WhatsApp'));
    assert.ok(orderComponentSrc.includes('not confirmed or paid yet'));
    assert.ok(orderComponentSrc.includes('press Send in WhatsApp'));
    assert.ok(orderComponentSrc.includes('buildPrintedCertificateWhatsAppHref'));

    const orderUtilSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'utils', 'printedCertificateOrder.ts'),
      'utf8'
    );
    assert.ok(!/\b149\b/.test(orderUtilSrc), 'printedCertificateOrder.ts must not hardcode 149');
    assert.ok(orderUtilSrc.includes('getSupportWhatsAppHref'));

    const guideSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'learning', 'GuideStepPlayer.tsx'),
      'utf8'
    );
    assert.ok(!guideSrc.includes('View, print, or share'));
    assert.ok(guideSrc.includes('order a printed copy'));

    const cssSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
    assert.ok(cssSrc.includes('@page certificate-page'));
    assert.ok(cssSrc.includes('size: A4 landscape'));
    assert.ok(cssSrc.includes('margin: 0'));
    assert.ok(cssSrc.includes('print-color-adjust: exact'));
    assert.ok(cssSrc.includes('-webkit-print-color-adjust: exact'));
    assert.ok(cssSrc.includes('html:has(.certificate-print-wrapper)'));
    assert.ok(cssSrc.includes('body:has(.certificate-print-wrapper) *'));
    assert.ok(cssSrc.includes('visibility: hidden !important'));
    assert.ok(cssSrc.includes('visibility: visible !important'));
    assert.ok(cssSrc.includes('backdrop-filter: none !important'));
    assert.ok(cssSrc.includes('#certificate-canvas'));
    assert.ok(cssSrc.includes('#certificate-canvas > svg'));
    assert.ok(cssSrc.includes('297mm'));
    assert.ok(cssSrc.includes('210mm'));
    assert.ok(cssSrc.includes('break-after: avoid !important'));
    assert.ok(cssSrc.includes('break-inside: avoid !important'));
    assert.ok(cssSrc.includes('header, footer, nav, aside, .print\\:hidden'));

    const pdfSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'pdfExport.ts'), 'utf8');
    assert.ok(pdfSrc.includes("orientation: 'landscape'"));
    assert.ok(pdfSrc.includes("format: 'a4'"));
    assert.ok(pdfSrc.includes('pixelRatio: 3'));
    assert.ok(pdfSrc.includes('scale: 3'));

    const tplSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'certificate', 'CertificateTemplate.tsx'), 'utf8');
    assert.ok(tplSrc.includes('resolved.titleHeading'));
    assert.ok(tplSrc.includes('resolved.titleSubtitle'));
    assert.ok(tplSrc.includes('resolved.bodyStatement'));
    assert.ok(tplSrc.includes('data-certificate-title={resolved.certificateTitle}'));
    assert.ok(tplSrc.includes('data-certificate-sentence='));
    assert.ok(tplSrc.includes('resolved.recipientName'));
    assert.ok(tplSrc.includes('resolved.formattedIssueDate'));
    assert.ok(tplSrc.includes('resolved.projectTitle'));
    assert.ok(tplSrc.includes('resolved.certificateId'));
    assert.ok(tplSrc.includes('resolved.verificationUrl'));
    assert.ok(tplSrc.includes('data-verification-url={resolved.verificationUrl}'));
    assert.ok(tplSrc.includes('width: 360'));
    assert.ok(tplSrc.includes('SCAN TO VERIFY'));
    assert.ok(tplSrc.includes('qrDataUrl'));
    assert.ok(tplSrc.includes('craftolearn.in/verify/'));
    assert.ok(!tplSrc.includes('print:hidden'), 'CertificateTemplate must never hide QR or verification URL in print');
    assert.ok(!tplSrc.includes('has been awarded this certificate in recognition of'));
    assert.ok(!tplSrc.includes('Certificate of Course Completion'));
    assert.ok(!tplSrc.includes('demonstrating verified technical mastery'));

    const svcSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'services', 'certificateService.ts'), 'utf8');
    assert.ok(svcSrc.includes("certificateTitle: 'Certificate of Achievement'"));
    assert.ok(svcSrc.includes("bodyStatement: 'successfully built and completed'"));
    assert.ok(!svcSrc.includes('Certificate of Course Completion'));
    assert.ok(!svcSrc.includes('demonstrating verified technical mastery'));

    const { DEFAULT_CERTIFICATE_CONFIG } = await import('../server/lib/certificates');
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.certificateTitle, 'Certificate of Achievement');
    assert.equal(DEFAULT_CERTIFICATE_CONFIG.bodyStatement, 'successfully built and completed');

    const { resolveCertificateDisplayFields } = await import('../src/utils/certificateGuilloche');
    const resolved = resolveCertificateDisplayFields({
      certificateId: 'CL-CERT-2027-PRINT1',
      studentNameSnapshot: 'Aarav Sen',
      projectNameSnapshot: 'Smart Auto Plant Watering System Kit',
      issuedAt: '2027-01-02T00:00:00.000Z',
    });
    assert.equal(resolved.certificateTitle, 'Certificate of Achievement');
    assert.equal(resolved.bodyStatement, 'successfully built and completed');
    assert.equal(resolved.recipientName, 'Aarav Sen');
    assert.equal(resolved.projectTitle, 'Smart Auto Plant Watering System Kit');
    assert.equal(resolved.certificateId, 'CL-CERT-2027-PRINT1');
    assert.ok(resolved.formattedIssueDate.includes('2027'));
    assert.equal(
      resolved.verificationUrl,
      'https://www.craftolearn.in/verify-certificate/CL-CERT-2027-PRINT1'
    );
    assert.equal(
      `This is to certify that ${resolved.recipientName} ${resolved.bodyStatement} ${resolved.projectTitle}.`,
      'This is to certify that Aarav Sen successfully built and completed Smart Auto Plant Watering System Kit.'
    );
  });

  it('wires accessible English/Hinglish GuideLanguageToggle into GuideStepPlayer', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const toggleSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'learning', 'GuideLanguageToggle.tsx'), 'utf8');
    assert.ok(toggleSrc.includes("cl_guide_language"));
    assert.ok(toggleSrc.includes('aria-pressed'));
    assert.ok(toggleSrc.includes('role="group"'));
    assert.ok(toggleSrc.includes('aria-label="Guide language"'));
    assert.ok(toggleSrc.includes('Safety Summary (Hinglish)'));
    assert.ok(toggleSrc.includes('Quick-Start Summary (Hinglish)'));

    const playerSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'learning', 'GuideStepPlayer.tsx'), 'utf8');
    assert.ok(playerSrc.includes("import { GuideLanguageToggle } from './GuideLanguageToggle'"));
    assert.ok(playerSrc.includes('<GuideLanguageToggle'));
  });
});
