import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedCatalog,
  computeDiscountPercent,
  filterUnifiedCatalog,
  partitionHomepageSections,
  shouldHideMobileBottomNav,
  shouldShowWhatsAppFab,
} from './storefront';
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
