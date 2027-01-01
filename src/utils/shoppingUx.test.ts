import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Product } from '../types';
import {
  filterAndSortParts,
  getPartSearchSuggestions,
  matchesPriceRange,
  MAX_COMPARE_PARTS,
  pushRecentlyViewed,
  sanitizeIdList,
  toggleComparePartId,
} from './shoppingUx';

function makePart(overrides: Partial<Product> & { id: string; slug: string; name: string }): Product {
  return {
    productType: 'part',
    categoryId: 'cat-sensors',
    categoryName: 'Sensors',
    shortDescription: 'Test component',
    description: 'Honest test description',
    price: 100,
    currency: 'INR',
    stock: 10,
    images: ['/assets/parts/dht11-sensor.svg'],
    thumbnail: '/assets/parts/dht11-sensor.svg',
    status: 'published',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const SAMPLE_PARTS: Product[] = [
  makePart({ id: 'p1', slug: 'dht11-sensor', name: 'DHT11 Sensor', price: 99, stock: 10, createdAt: '2026-01-03T00:00:00Z' }),
  makePart({ id: 'p2', slug: 'hc-sr04-ultrasonic-sensor', name: 'HC-SR04 Ultrasonic Sensor', price: 149, stock: 0, createdAt: '2026-01-02T00:00:00Z' }),
  makePart({ id: 'p3', slug: 'esp32-cam', name: 'ESP32-CAM Vision Module', categoryId: 'cat-mcu', categoryName: 'Microcontrollers', price: 499, stock: 5, createdAt: '2026-01-04T00:00:00Z' }),
  makePart({ id: 'p4', slug: 'digital-multimeter', name: 'Compact Digital Multimeter', categoryId: 'cat-tools', categoryName: 'Tools', price: 699, stock: 4, createdAt: '2026-01-01T00:00:00Z' }),
];

test('sanitizeIdList trims, drops blanks/non-strings, and deduplicates', () => {
  assert.deepEqual(
    sanitizeIdList([' p1 ', 'p2', '', null, 42, 'p1', 'p3  ']),
    ['p1', 'p2', 'p3']
  );
  assert.deepEqual(sanitizeIdList('not-an-array'), []);
});

test('matchesPriceRange partitions India INR tiers cleanly', () => {
  assert.equal(matchesPriceRange(99, 'all'), true);
  assert.equal(matchesPriceRange(149, 'under-150'), true);
  assert.equal(matchesPriceRange(150, 'under-150'), false);
  assert.equal(matchesPriceRange(150, '150-499'), true);
  assert.equal(matchesPriceRange(499, '150-499'), true);
  assert.equal(matchesPriceRange(500, '150-499'), false);
  assert.equal(matchesPriceRange(500, '500-plus'), true);
  assert.equal(matchesPriceRange(499, '500-plus'), false);
});

test('pushRecentlyViewed dedupes case-insensitively, promotes latest, and caps length', () => {
  const step1 = pushRecentlyViewed([], 'dht11-sensor', 100, 3);
  const step2 = pushRecentlyViewed(step1, 'esp32-cam', 200, 3);
  const step3 = pushRecentlyViewed(step2, 'DHT11-sensor', 300, 3);
  assert.deepEqual(
    step3.map((e) => e.slug),
    ['DHT11-sensor', 'esp32-cam']
  );
  const step4 = pushRecentlyViewed(step3, 'sg90-servo-motor', 400, 3);
  const step5 = pushRecentlyViewed(step4, 'lcd-16x2-i2c', 500, 3);
  assert.equal(step5.length, 3);
  assert.equal(step5[0].slug, 'lcd-16x2-i2c');
});

test('toggleComparePartId adds, removes, and enforces max 3 parts', () => {
  const r1 = toggleComparePartId([], 'p1');
  assert.deepEqual(r1, { ids: ['p1'], added: true, limitReached: false });
  const r2 = toggleComparePartId(r1.ids, 'p2');
  const r3 = toggleComparePartId(r2.ids, 'p3');
  assert.equal(r3.ids.length, MAX_COMPARE_PARTS);
  const r4 = toggleComparePartId(r3.ids, 'p4');
  assert.equal(r4.limitReached, true);
  assert.equal(r4.added, false);
  assert.deepEqual(r4.ids, ['p1', 'p2', 'p3']);
  const r5 = toggleComparePartId(r3.ids, 'p2');
  assert.deepEqual(r5, { ids: ['p1', 'p3'], added: false, limitReached: false });
});

test('getPartSearchSuggestions returns popular terms when empty and matches parts when typed', () => {
  const empty = getPartSearchSuggestions(SAMPLE_PARTS, '');
  assert.ok(empty.length >= 4);
  assert.equal(empty[0].kind, 'popular');

  const typed = getPartSearchSuggestions(SAMPLE_PARTS, 'ultrasonic');
  assert.equal(typed.length, 1);
  assert.equal(typed[0].kind, 'part');
  assert.equal(typed[0].slug, 'hc-sr04-ultrasonic-sensor');
  assert.equal(typed[0].price, 149);
});

test('filterAndSortParts supports price, in-stock, saved wishlist, and all 4 sort modes', () => {
  assert.deepEqual(
    filterAndSortParts(SAMPLE_PARTS, { priceRange: 'under-150', inStockOnly: true }).map((p) => p.id),
    ['p1']
  );
  assert.deepEqual(
    filterAndSortParts(SAMPLE_PARTS, {
      savedOnly: true,
      savedIds: new Set(['p2', 'p4']),
      sortBy: 'price-high',
    }).map((p) => p.id),
    ['p4', 'p2']
  );
  assert.deepEqual(
    filterAndSortParts(SAMPLE_PARTS, { sortBy: 'price-low' }).map((p) => p.id),
    ['p1', 'p2', 'p3', 'p4']
  );
  assert.deepEqual(
    filterAndSortParts(SAMPLE_PARTS, { sortBy: 'name-asc' }).map((p) => p.id),
    ['p4', 'p1', 'p3', 'p2']
  );
  assert.deepEqual(
    filterAndSortParts(SAMPLE_PARTS, { sortBy: 'newest' }).map((p) => p.id),
    ['p3', 'p1', 'p2', 'p4']
  );
});

test('Round C UI wiring assertions hold across Wishlist, MobileBottomNav, and PartsPage', () => {
  const root = process.cwd();
  const wishlistSrc = fs.readFileSync(path.join(root, 'src/context/WishlistContext.tsx'), 'utf8');
  assert.match(wishlistSrc, /craftolearn_wishlist_v1/);
  assert.match(wishlistSrc, /sanitizeIdList/);

  const navSrc = fs.readFileSync(path.join(root, 'src/components/common/MobileBottomNav.tsx'), 'utf8');
  assert.doesNotMatch(navSrc, /text-\[#64748B\]/);
  assert.match(navSrc, /text-\[#475569\]/);
  assert.match(navSrc, /focus-visible:outline-2/);

  const partsSrc = fs.readFileSync(path.join(root, 'src/pages/PartsPage.tsx'), 'utf8');
  assert.match(partsSrc, /PartCompareModal/);
  assert.match(partsSrc, /RecentlyViewedStrip/);
  assert.match(partsSrc, /PRICE_FILTER_OPTIONS/);
  assert.match(partsSrc, /Saved \(\{savedPartsCount\}\)/);
  assert.match(partsSrc, /showCompare/);

  const pdpSrc = fs.readFileSync(path.join(root, 'src/pages/ProductDetailPage.tsx'), 'utf8');
  assert.match(pdpSrc, /recordRecentlyViewed/);
  assert.match(pdpSrc, /RecentlyViewedStrip/);
});
