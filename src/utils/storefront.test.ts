import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthUrl,
  buildUnifiedCatalog,
  clampCartQuantity,
  computeDiscountPercent,
  filterUnifiedCatalog,
  getEmailPrefill,
  getSafeNextPath,
  normalizeIndianMobileInput,
  parseCheckoutPaymentMode,
  partitionHomepageSections,
  shouldHideMobileBottomNav,
  shouldShowFooter,
  shouldShowNavbarSearch,
  shouldShowWhatsAppFab,
} from './storefront';
import { SwrCache } from './catalogCache';
import type { Product, Project } from '../types';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: overrides.id || 'p1',
    name: overrides.name || 'ESP32 Smart Kit',
    slug: overrides.slug || 'esp32-smart-kit',
    shortDescription: overrides.shortDescription || 'WiFi IoT kit',
    description: overrides.description || 'Complete WiFi IoT starter hardware',
    price: overrides.price ?? 799,
    compareAtPrice: overrides.compareAtPrice,
    currency: '₹',
    stock: overrides.stock ?? 10,
    status: 'published',
    featured: overrides.featured ?? false,
    categoryId: overrides.categoryId || 'cat-iot',
    categoryName: overrides.categoryName || 'IoT',
    createdAt: overrides.createdAt || new Date().toISOString(),
    ...overrides,
  } as Product;
}

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'proj1',
    title: overrides.title || 'Smart Radar Guide',
    slug: overrides.slug || 'smart-radar-guide',
    shortDescription: overrides.shortDescription || 'Ultrasonic radar exhibition kit',
    description: overrides.description || 'Build an ultrasonic servo radar',
    category: overrides.category || 'Exhibition',
    difficulty: overrides.difficulty || 'Beginner',
    status: 'published',
    featured: overrides.featured ?? false,
    createdAt: overrides.createdAt || new Date().toISOString(),
    ...overrides,
  } as Project;
}

test('computeDiscountPercent calculates exact integer savings and ignores invalid MRP', () => {
  assert.equal(computeDiscountPercent(799, 999), 20);
  assert.equal(computeDiscountPercent(500, 500), 0);
  assert.equal(computeDiscountPercent(500, 400), 0);
  assert.equal(computeDiscountPercent(500, undefined), 0);
});

test('buildUnifiedCatalog merges linked product/project into a single card without duplicates', () => {
  const proj = makeProject({ id: 'proj-esp', title: 'ESP32 Weather Station' });
  const prod = makeProduct({ id: 'prod-esp', name: 'ESP32 Weather Kit', projectId: 'proj-esp', price: 899, compareAtPrice: 1199 });
  const standaloneProj = makeProject({ id: 'proj-radar', title: 'Ultrasonic Radar', slug: 'ultrasonic-radar' });

  const unified = buildUnifiedCatalog([prod], [proj, standaloneProj]);
  assert.equal(unified.length, 2);
  assert.equal(unified[0].discountPercent, 25);
  assert.equal(unified[0].specLabel, 'ESP32');
  assert.equal(unified[1].kind, 'project');
});

test('partitionHomepageSections strictly deduplicates small catalogs between trending and deals', () => {
  const products = [
    makeProduct({ id: '1', name: 'Kit A', price: 699, compareAtPrice: 999, featured: true }),
    makeProduct({ id: '2', name: 'Kit B', price: 799, compareAtPrice: 999 }),
    makeProduct({ id: '3', name: 'Kit C', price: 899 }),
    makeProduct({ id: '4', name: 'Kit D', price: 599 }),
  ];

  const unified = buildUnifiedCatalog(products, []);
  const { trending, deals } = partitionHomepageSections(unified);

  const trendingKeys = new Set(trending.map((t) => t.key));
  assert.ok(deals.length >= 1, 'Expected at least 1 deal in Deals container');
  for (const deal of deals) {
    assert.equal(trendingKeys.has(deal.key), false, `Duplicate item ${deal.key} found in both Trending and Deals`);
  }
});

test('filterUnifiedCatalog matches search text and discovery chips', () => {
  const unified = buildUnifiedCatalog(
    [
      makeProduct({ id: '1', name: 'Arduino Uno Starter Kit', categoryName: 'School / ATL', shortDescription: 'LEDs and breadboard basics', description: 'Classroom microcontroller starter pack' }),
      makeProduct({ id: '2', name: 'ESP32 IoT Relay Board', categoryName: 'IoT', shortDescription: 'WiFi automation board', description: 'Smart home relay module with ESP32' }),
      makeProduct({ id: '3', name: 'Autonomous Line Follower Robot', categoryName: 'Robotics', shortDescription: '2WD motor chassis rover', description: 'IR sensor robotics learning chassis' }),
    ],
    []
  );

  assert.equal(filterUnifiedCatalog(unified, '', 'all').length, 3);
  assert.equal(filterUnifiedCatalog(unified, '', 'esp32').length, 1);
  assert.equal(filterUnifiedCatalog(unified, '', 'robotics').length, 1);
  assert.equal(filterUnifiedCatalog(unified, 'uno', 'all').length, 1);
});

test('route visibility predicates hide bottom nav on checkout, pay, auth, and admin', () => {
  assert.equal(shouldHideMobileBottomNav('/'), false);
  assert.equal(shouldHideMobileBottomNav('/shop'), false);
  assert.equal(shouldHideMobileBottomNav('/products/esp32'), false);
  assert.equal(shouldHideMobileBottomNav('/checkout'), true);
  assert.equal(shouldHideMobileBottomNav('/pay/123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(shouldHideMobileBottomNav('/login'), true);
  assert.equal(shouldHideMobileBottomNav('/signup'), true);
  assert.equal(shouldHideMobileBottomNav('/admin/orders'), true);

  assert.equal(shouldShowWhatsAppFab('/'), true);
  assert.equal(shouldShowWhatsAppFab('/checkout'), false);
  assert.equal(shouldShowWhatsAppFab('/pay/abc'), false);
  assert.equal(shouldShowWhatsAppFab('/admin'), false);
});

test('shouldShowFooter renders footer on homepage, catalog/product pages, and static informational/legal pages', () => {
  const allowed = [
    '/',
    '/?ref=nav',
    '/kits',
    '/parts',
    '/product/uno-r3',
    '/products/esp32-kit',
    '/projects/radar-kit',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/shipping',
    '/returns',
    '/faq',
    '/verify-certificate',
    '/verify-certificate/CL-2026-001',
  ];
  for (const path of allowed) {
    assert.equal(shouldShowFooter(path), true, `Expected footer to show on ${path}`);
  }

  const hidden = [
    '/shop',
    '/projects',
    '/learn',
    '/learn/esp32-kit',
    '/lab/esp32-kit',
    '/cart',
    '/checkout',
    '/order-kit/esp32-kit',
    '/direct-order/esp32-kit',
    '/pay/session-123',
    '/order-confirmation/ord-123',
    '/orders/ord-123',
    '/track-order',
    '/track-order/ord-123',
    '/account',
    '/account/edit-profile',
    '/account/addresses',
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/admin',
    '/admin/orders',
  ];
  for (const path of hidden) {
    assert.equal(shouldShowFooter(path), false, `Expected footer to hide on ${path}`);
  }
});

test('shouldShowNavbarSearch shows search bar only on discovery pages', () => {
  for (const path of ['/', '/kits', '/parts', '/shop', '/parts?category=esp32']) {
    assert.equal(shouldShowNavbarSearch(path), true, `Expected search bar on ${path}`);
  }
  for (const path of [
    '/account',
    '/account/edit-profile',
    '/cart',
    '/checkout',
    '/pay/session-123',
    '/login',
    '/signup',
    '/product/esp32',
    '/admin',
  ]) {
    assert.equal(shouldShowNavbarSearch(path), false, `Expected search bar hidden on ${path}`);
  }
});

test('getSafeNextPath and buildAuthUrl preserve valid return routes and block unsafe/loop targets', () => {
  assert.equal(getSafeNextPath('?next=%2Fcheckout'), '/checkout');
  assert.equal(getSafeNextPath('?redirect=%2Faccount%3Ftab%3Dorders'), '/account?tab=orders');
  assert.equal(getSafeNextPath('?next=%2F%2Fevil.com'), null);
  assert.equal(getSafeNextPath('?next=%2F%5Cevil.com'), null);
  assert.equal(getSafeNextPath('?next=https%3A%2F%2Fevil.com'), null);
  assert.equal(getSafeNextPath('?next=%2Flogin'), null);
  assert.equal(getSafeNextPath('?next=%2Fsignup%3Ffoo%3D1'), null);
  assert.equal(getSafeNextPath('?next=%2Fforgot-password'), null);
  assert.equal(getSafeNextPath('?next=%2Freset-password%3Ftype%3Drecovery'), null);

  assert.equal(buildAuthUrl('/login', '/checkout'), '/login?next=%2Fcheckout');
  assert.equal(buildAuthUrl('/signup', '//evil.com'), '/signup');
  assert.equal(buildAuthUrl('/login', '/login'), '/login');
  assert.equal(
    buildAuthUrl('/forgot-password', '/checkout', 'Maker@Example.com'),
    '/forgot-password?next=%2Fcheckout&email=maker%40example.com'
  );
  assert.equal(buildAuthUrl('/login', '/reset-password', 'not-an-email'), '/login');
  assert.equal(getEmailPrefill('?email=Student%40CraftoLearn.in'), 'student@craftolearn.in');
  assert.equal(getEmailPrefill('?email=bad'), '');
});

test('normalizeIndianMobileInput strips +91, 0, spaces, and dashes safely', () => {
  assert.deepEqual(normalizeIndianMobileInput('+91 98765-43210'), {
    digits: '9876543210',
    isValid: true,
    formatted: '98765 43210',
  });
  assert.deepEqual(normalizeIndianMobileInput('098765 43210'), {
    digits: '9876543210',
    isValid: true,
    formatted: '98765 43210',
  });
  assert.deepEqual(normalizeIndianMobileInput('919876543210'), {
    digits: '9876543210',
    isValid: true,
    formatted: '98765 43210',
  });
  assert.equal(normalizeIndianMobileInput('1234567890').isValid, false);
  assert.equal(normalizeIndianMobileInput('98765').isValid, false);
});

test('clampCartQuantity enforces integer bounds against stock', () => {
  assert.equal(clampCartQuantity(3, 5), 3);
  assert.equal(clampCartQuantity(10, 4), 4);
  assert.equal(clampCartQuantity(2.9, 5), 2);
  assert.equal(clampCartQuantity(1, 0), 0);
  assert.equal(clampCartQuantity(-3, 5), 0);
  assert.equal(clampCartQuantity(NaN, 5), 0);
});

test('parseCheckoutPaymentMode accepts known modes and defaults to upi_app', () => {
  assert.equal(parseCheckoutPaymentMode('?mode=qr'), 'qr');
  assert.equal(parseCheckoutPaymentMode('?mode=utr'), 'utr');
  assert.equal(parseCheckoutPaymentMode('?mode=upi_app'), 'upi_app');
  assert.equal(parseCheckoutPaymentMode('?mode=unknown'), 'upi_app');
  assert.equal(parseCheckoutPaymentMode(''), 'upi_app');
});

test('SwrCache serves fresh hits, deduplicates in-flight fetches, and invalidates cleanly', async () => {
  const cache = new SwrCache<string[]>({ ttlMs: 1_000, staleMs: 5_000 });
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 10));
    return [`v${calls}`];
  };

  const [a, b] = await Promise.all([cache.getOrFetch(fetcher), cache.getOrFetch(fetcher)]);
  assert.deepEqual(a, ['v1']);
  assert.deepEqual(b, ['v1']);
  assert.equal(calls, 1);

  const hit = await cache.getOrFetch(fetcher);
  assert.deepEqual(hit, ['v1']);
  assert.equal(calls, 1);

  cache.invalidate();
  assert.equal(cache.peek(), null);
  const refreshed = await cache.getOrFetch(fetcher);
  assert.deepEqual(refreshed, ['v2']);
  assert.equal(calls, 2);
});

