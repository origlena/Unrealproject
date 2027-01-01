import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatDisplayPrice, normalizeDisplayCurrency } from './catalog';
import { ALL_SEO_CATEGORIES } from '../config/seoCategories';

const rootDir = process.cwd();

test('normalizeDisplayCurrency converts INR/Rs/empty variants to ₹ symbol', () => {
  assert.equal(normalizeDisplayCurrency('INR'), '₹');
  assert.equal(normalizeDisplayCurrency('inr'), '₹');
  assert.equal(normalizeDisplayCurrency(' INR '), '₹');
  assert.equal(normalizeDisplayCurrency('Rs.'), '₹');
  assert.equal(normalizeDisplayCurrency('Rs'), '₹');
  assert.equal(normalizeDisplayCurrency('Rupees'), '₹');
  assert.equal(normalizeDisplayCurrency(''), '₹');
  assert.equal(normalizeDisplayCurrency(null), '₹');
  assert.equal(normalizeDisplayCurrency(undefined), '₹');
  assert.equal(normalizeDisplayCurrency('₹'), '₹');
});

test('formatDisplayPrice formats prices as ₹ with Indian en-IN grouping', () => {
  assert.equal(formatDisplayPrice(1199), '₹1,199');
  assert.equal(formatDisplayPrice(1299, 'INR'), '₹1,299');
  assert.equal(formatDisplayPrice(999, 'inr'), '₹999');
  assert.equal(formatDisplayPrice(399, 'Rs.'), '₹399');
  assert.equal(formatDisplayPrice(100000, 'INR'), '₹1,00,000');
  assert.equal(formatDisplayPrice(0), '₹0');
  assert.equal(formatDisplayPrice(-50), '₹0');
});

test('visible UI copy, product mappers, and llms.txt never expose raw INR text', () => {
  // Category titles, descriptions, guide copy, and FAQs must not contain visible "INR"
  for (const cat of ALL_SEO_CATEGORIES) {
    const visibleText = [
      cat.title,
      cat.metaDescription,
      cat.h1,
      cat.bottomGuideTitle,
      ...cat.bottomGuideParagraphs,
      ...cat.faqs.flatMap((f) => [f.question, f.answer]),
    ].join(' ');
    assert.doesNotMatch(visibleText, /\bINR\b/, `Category ${cat.slug} contains visible INR text`);
  }

  // Static llms.txt catalog header and currency line use ₹ instead of INR
  const staticLlms = fs.readFileSync(path.join(rootDir, 'public', 'llms.txt'), 'utf8');
  assert.ok(staticLlms.includes('## Live Catalog Snapshot (₹)'));
  assert.ok(staticLlms.includes('- Currency: Indian Rupee (₹)'));
  assert.doesNotMatch(staticLlms, /\(INR,?\s*₹?\)/);

  // All key UI/service currency display paths normalize through normalizeDisplayCurrency
  const checkedFiles = [
    'src/services/productService.ts',
    'src/services/orderService.ts',
    'src/services/userService.ts',
    'src/components/shop/ProductCard.tsx',
    'src/components/shop/PartCard.tsx',
    'src/pages/ProductDetailPage.tsx',
    'src/pages/CartPage.tsx',
    'src/components/common/Navbar.tsx',
    'src/components/account/OrdersTab.tsx',
    'src/components/account/CartTab.tsx',
    'src/components/admin/AdminOrdersView.tsx',
  ];
  for (const rel of checkedFiles) {
    const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.match(content, /normalizeDisplayCurrency/, `${rel} must use normalizeDisplayCurrency`);
  }

  // Admin copilot visible playbook description uses ₹
  const copilot = fs.readFileSync(path.join(rootDir, 'src', 'components', 'admin', 'AdminAiCopilot.tsx'), 'utf8');
  assert.ok(copilot.includes("description: '30-day ₹ revenue, AOV, Kit vs Part split & top SKUs'"));
});

test('schema.org JSON-LD, Open Graph meta, and merchant feeds intentionally keep ISO INR code', () => {
  const seoHtml = fs.readFileSync(path.join(rootDir, 'server', 'lib', 'seoHtml.ts'), 'utf8');
  assert.match(seoHtml, /<g:price>.*INR<\/g:price>/);
  assert.match(seoHtml, /priceCurrency:\s*'INR'/);
  assert.match(seoHtml, /product:price:currency/);
  assert.ok(seoHtml.includes("'- Currency: Indian Rupee (₹)'"));
  assert.ok(!seoHtml.includes("'- Currency: Indian Rupee (INR, ₹)'"));
});
