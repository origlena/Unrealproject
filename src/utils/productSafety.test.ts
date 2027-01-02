import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Product } from '../types';
import { getProductSafetyWarnings, getRelatedProducts } from './productSafety';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p-default',
  name: 'Generic Sensor',
  slug: 'generic-sensor',
  shortDescription: 'A test electronic module.',
  description: 'A test electronic module for STEM builds.',
  price: 199,
  currency: '₹',
  images: [],
  thumbnail: '',
  categoryId: 'cat-sensors',
  categoryName: 'Sensors',
  stock: 10,
  sku: 'CL-TEST',
  status: 'published',
  difficulty: 'Beginner',
  productType: 'part',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('getProductSafetyWarnings', () => {
  it('returns empty array for null/undefined product', () => {
    assert.deepEqual(getProductSafetyWarnings(null), []);
    assert.deepEqual(getProductSafetyWarnings(undefined), []);
  });

  it('includes baseline low-voltage, power-off, and supervision warnings', () => {
    const warnings = getProductSafetyWarnings(makeProduct({ name: 'Arduino Uno R3' }));
    const ids = warnings.map((w) => w.id);
    assert.ok(ids.includes('low-voltage'));
    assert.ok(ids.includes('power-off-wiring'));
    assert.ok(ids.includes('supervision'));
  });

  it('adds water & pump warning for smart auto plant watering kit', () => {
    const warnings = getProductSafetyWarnings(
      makeProduct({
        productType: 'kit',
        name: 'Smart Auto Plant Watering System Kit',
        shortDescription: 'Includes mini water pump and soil moisture sensor.',
      })
    );
    const ids = warnings.map((w) => w.id);
    assert.ok(ids.includes('water-electronics'));
    assert.ok(warnings.some((w) => /never run the mini water pump dry/i.test(w.text)));
  });

  it('adds targeted warnings for relay, battery/buck, gas sensors, and motors/servos', () => {
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: 'Relay Module 1CH 5V' })).some(
        (w) => w.id === 'relay-safety'
      )
    );
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: 'LM2596 Buck Converter' })).some(
        (w) => w.id === 'battery-polarity'
      )
    );
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: '18650 Battery Holder' })).some(
        (w) => w.id === 'battery-polarity'
      )
    );
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: 'MQ2 Gas Sensor' })).some(
        (w) => w.id === 'gas-sensor-heat'
      )
    );
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: 'MQ135 Air Quality Sensor' })).some(
        (w) => w.id === 'gas-sensor-heat'
      )
    );
    assert.ok(
      getProductSafetyWarnings(makeProduct({ name: 'SG90 Servo Motor' })).some(
        (w) => w.id === 'moving-parts'
      )
    );
  });
});

describe('getRelatedProducts', () => {
  it('returns empty array for empty/null input', () => {
    assert.deepEqual(getRelatedProducts(null, []), []);
    assert.deepEqual(getRelatedProducts(makeProduct({}), []), []);
  });

  it('excludes current item and drafts, prioritizes same type, category, and stock', () => {
    const current = makeProduct({
      id: 'p-1',
      slug: 'dht11-sensor',
      name: 'DHT11 Sensor',
      productType: 'part',
      categoryName: 'Sensors',
      price: 99,
    });
    const catalog: Product[] = [
      current,
      makeProduct({
        id: 'p-1-dup-slug',
        slug: 'dht11-sensor',
        name: 'Duplicate Slug',
      }),
      makeProduct({
        id: 'p-draft',
        slug: 'draft-sensor',
        name: 'Draft Sensor',
        status: 'draft',
        categoryName: 'Sensors',
      }),
      makeProduct({
        id: 'p-kit',
        slug: 'parking-kit',
        name: 'Smart Ultrasonic Parking Assistant',
        productType: 'kit',
        categoryName: 'Project Kits',
        price: 1199,
      }),
      makeProduct({
        id: 'p-same-cat-oos',
        slug: 'bmp280-sensor',
        name: 'BMP280 Sensor',
        productType: 'part',
        categoryName: 'Sensors',
        stock: 0,
        price: 149,
      }),
      makeProduct({
        id: 'p-same-cat-instock-expensive',
        slug: 'dht22-sensor',
        name: 'DHT22 Sensor',
        productType: 'part',
        categoryName: 'Sensors',
        stock: 10,
        price: 299,
      }),
      makeProduct({
        id: 'p-same-cat-instock-cheap',
        slug: 'ldr-module',
        name: 'LDR Module',
        productType: 'part',
        categoryName: 'Sensors',
        stock: 10,
        price: 49,
      }),
      makeProduct({
        id: 'p-other-cat-instock',
        slug: 'sg90-servo-motor',
        name: 'SG90 Servo Motor',
        productType: 'part',
        categoryName: 'Motors',
        stock: 10,
        price: 99,
      }),
    ];

    const related = getRelatedProducts(current, catalog, 4);
    assert.equal(related.length, 4);
    assert.deepEqual(
      related.map((p) => p.id),
      [
        'p-same-cat-instock-expensive',
        'p-same-cat-instock-cheap',
        'p-same-cat-oos',
        'p-other-cat-instock',
      ]
    );
  });

  it('for kits, prioritizes companion kit and matching BOM/use-case parts over unrelated cheapest parts', () => {
    const plantKit = makeProduct({
      id: 'kit-plant',
      slug: 'smart-auto-plant-watering-system-kit',
      name: 'Smart Auto Plant Watering System Kit',
      productType: 'kit',
      categoryName: 'ESP32 & IoT Kits',
      price: 999,
    });
    const catalog: Product[] = [
      plantKit,
      makeProduct({
        id: 'part-cheap-unrelated',
        slug: 'resistor-kit',
        name: 'Resistor Kit',
        productType: 'part',
        categoryName: 'Breadboards & Wires',
        price: 29,
      }),
      makeProduct({
        id: 'part-esp32',
        slug: 'esp32-nodemcu-development-board-2',
        name: 'ESP32 DevKit V1',
        productType: 'part',
        categoryName: 'Microcontrollers',
        price: 499,
      }),
      makeProduct({
        id: 'part-soil',
        slug: 'soil-moisture-sensor-module',
        name: 'Soil Moisture Sensor Module',
        productType: 'part',
        categoryName: 'Sensors',
        price: 99,
      }),
      makeProduct({
        id: 'part-relay',
        slug: 'relay-module-1ch-5v',
        name: '1-Channel 5V Relay Module',
        productType: 'part',
        categoryName: 'Motors & Drivers',
        price: 79,
      }),
      makeProduct({
        id: 'kit-parking',
        slug: 'smart-ultrasonic-parking-assistant-arduino-uno',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        productType: 'kit',
        categoryName: 'Arduino Kits',
        price: 1199,
      }),
    ];

    const related = getRelatedProducts(plantKit, catalog, 4);
    assert.deepEqual(
      related.map((p) => p.id),
      ['kit-parking', 'part-esp32', 'part-soil', 'part-relay']
    );
  });
});

describe('Trust, conversion & accessibility source invariants', () => {
  const root = process.cwd();
  const home = readFileSync(join(root, 'src/pages/HomePage.tsx'), 'utf8');
  const faqPreview = readFileSync(join(root, 'src/components/home/HomeFaqPreview.tsx'), 'utf8');
  const pdp = readFileSync(join(root, 'src/pages/ProductDetailPage.tsx'), 'utf8');
  const parts = readFileSync(join(root, 'src/pages/PartsPage.tsx'), 'utf8');

  it('HomePage includes kits/parts CTAs, full trust strip, honest new store copy, FAQ preview, and Instagram URL', () => {
    assert.match(home, /Shop Project Kits/);
    assert.match(home, /Shop Spare Parts/);
    assert.match(home, /TRUST_STRIP/);
    assert.match(home, /7-Day DOA/);
    assert.match(home, /Instant UPI Only/);
    assert.match(home, /New Store/i);
    assert.match(home, /First Customers Welcome/i);
    assert.match(home, /HomeFaqPreview/);
    assert.match(home, /https:\/\/www\.instagram\.com\/craftolearn/);
  });

  it('HomeFaqPreview uses accessible disclosure semantics and accurate policy values', () => {
    assert.match(faqPreview, /aria-expanded=\{isOpen\}/);
    assert.match(faqPreview, /aria-controls=\{panelId\}/);
    assert.match(faqPreview, /role="region"/);
    assert.match(faqPreview, /BRAND\.flatShippingFee/);
    assert.match(faqPreview, /BRAND\.freeShippingThreshold/);
    assert.match(faqPreview, /no COD/i);
    assert.doesNotMatch(faqPreview, /CONCEPT_IMAGE_LABEL|concept image/i);
  });

  it('ProductDetailPage includes shipping/DOA/UPI box, safety warnings, related products, sticky mobile bar, and accessibility labels', () => {
    assert.match(pdp, /aria-label="Shipping, returns and payment policy"/);
    assert.match(pdp, /aria-label="Safety and handling warnings"/);
    assert.match(pdp, /Safety &amp; Handling Warnings/);
    assert.match(pdp, /aria-label="Related products"/);
    assert.match(pdp, /aria-label="Quick purchase actions"/);
    assert.match(pdp, /htmlFor="delivery-pincode-input"/);
    assert.match(pdp, /min-h-\[44px\]/);
    assert.doesNotMatch(pdp, /CONCEPT_IMAGE_LABEL/);
    assert.match(pdp, /readSsrEntity/);
    assert.match(pdp, /normalizeDisplayCurrency/);
  });

  it('PartsPage supports URL category reset, deterministic price sorting, reset button, honest empty states, and accessible controls', () => {
    const shoppingUx = readFileSync(join(root, 'src/utils/shoppingUx.ts'), 'utf8');
    assert.match(parts, /setSelectedCategory\(urlCategoryParam \|\| 'all'\)/);
    assert.match(parts, /filterAndSortParts/);
    assert.match(shoppingUx, /localeCompare/);
    assert.match(parts, /aria-label="Reset all filters"/);
    assert.match(parts, /aria-live="polite"/);
    assert.match(parts, /aria-pressed=\{isActive\}/);
    assert.match(parts, /aria-expanded=\{isOpen\}/);
    assert.match(parts, /aria-controls=\{panelId\}/);
  });
});
