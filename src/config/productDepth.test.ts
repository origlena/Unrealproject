import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_PRODUCT_DEPTH_SLUGS,
  getPrimarySeoCategory,
  getProductDepth,
  matchesPrimarySeoCategory,
  normalizeSpecRows,
} from './productDepth';
import { getSeoCategoryBySlug } from './seoCategories';
import { CONCEPT_PARTS_MANIFEST } from './conceptPartsManifest';
import { CANONICAL_PRODUCT_SLUG_ENTRIES } from './slugAliases';
import { SEO_GUIDE_LINKS } from './seoGuideLinks';
import { SEO_COMPARISON_GUIDES } from './seoComparisonGuides';

describe('Product Depth (all 45 products: 2 kits + 3 core boards + 40 concept parts)', () => {
  it('covers exactly 45 canonical product slugs', () => {
    assert.equal(ALL_PRODUCT_DEPTH_SLUGS.length, 45);
    const set = new Set(ALL_PRODUCT_DEPTH_SLUGS);

    for (const entry of CANONICAL_PRODUCT_SLUG_ENTRIES) {
      assert.ok(set.has(entry.canonicalSlug), `Missing core slug ${entry.canonicalSlug}`);
    }
    for (const part of CONCEPT_PARTS_MANIFEST) {
      assert.ok(set.has(part.slug), `Missing concept part slug ${part.slug}`);
    }
  });

  it('resolves honest specs, box contents, and category FAQs for every canonical and alias slug', () => {
    for (const slug of ALL_PRODUCT_DEPTH_SLUGS) {
      const depth = getProductDepth({ slug, name: slug, productType: slug.includes('kit') || slug.includes('parking') ? 'kit' : 'part' });
      assert.ok(depth.specs.length >= 3, `Expected >=3 spec rows for ${slug}`);
      assert.ok(
        depth.specs.some((s) => s.value.toLowerCase().includes('check datasheet')),
        `Expected honest 'check datasheet' marker for ${slug}`
      );
      assert.ok(depth.boxContents.length >= 1, `Expected box contents for ${slug}`);
      assert.ok(depth.faqs.length >= 2, `Expected category FAQs for ${slug}`);
    }

    // Legacy / DB alias slugs resolve identically to canonical entries
    for (const entry of CANONICAL_PRODUCT_SLUG_ENTRIES) {
      const canonicalDepth = getProductDepth({ slug: entry.canonicalSlug });
      for (const alias of entry.aliases) {
        const aliasDepth = getProductDepth({ slug: alias });
        assert.deepEqual(aliasDepth.specs, canonicalDepth.specs, `Alias ${alias} should match ${entry.canonicalSlug}`);
        assert.deepEqual(aliasDepth.boxContents, canonicalDepth.boxContents);
      }
    }
  });

  it('normalizes raw DB specs strings into label/value rows without inventing values', () => {
    const fallback = getProductDepth({ slug: 'arduino-uno-r3' }).specs;
    const rows = normalizeSpecRows(['Logic Level: 5V TTL', 'USB Connector: Type-B'], fallback);
    assert.equal(rows[0].label, 'Logic Level');
    assert.equal(rows[0].value, '5V TTL');
    assert.equal(rows[1].label, 'USB Connector');
    assert.equal(rows[1].value, 'Type-B');
    assert.ok(rows.length >= 3, 'Sparse DB specs should include honest fallback rows');
  });

  it('keeps lightweight SEO_GUIDE_LINKS in sync with SEO_COMPARISON_GUIDES', () => {
    assert.deepEqual(
      SEO_GUIDE_LINKS.map((g) => g.slug),
      SEO_COMPARISON_GUIDES.map((g) => g.slug)
    );
    assert.deepEqual(
      SEO_GUIDE_LINKS.map((g) => g.path),
      SEO_COMPARISON_GUIDES.map((g) => g.path)
    );
    assert.deepEqual(
      SEO_GUIDE_LINKS.map((g) => g.categoryLabel),
      SEO_COMPARISON_GUIDES.map((g) => g.categoryLabel)
    );
  });

  it('enforces touch target, contrast, and lightweight bundle guardrails', () => {
    const footerSrc = fs.readFileSync(path.resolve('src/components/common/Footer.tsx'), 'utf8');
    assert.ok(footerSrc.includes('seoGuideLinks'), 'Footer must import lightweight seoGuideLinks');
    assert.ok(!footerSrc.includes('seoComparisonGuides'), 'Footer must not eagerly import full guide articles');
    assert.ok(footerSrc.includes('min-h-[44px]'), 'Footer must enforce >=44px mobile touch targets');

    const pdpSrc = fs.readFileSync(path.resolve('src/pages/ProductDetailPage.tsx'), 'utf8');
    assert.ok(pdpSrc.includes('<table'), 'ProductDetailPage must render a semantic specs table');
    assert.ok(pdpSrc.includes('product-category-faq-heading'), 'ProductDetailPage must render category FAQs');
    assert.ok(pdpSrc.includes('w-11 h-11'), 'ProductDetailPage qty buttons must be >=44px');
  });

  it('assigns ESP32 to the Plant Watering Kit and enforces strict single primary category matching', () => {
    const plantDepth = getProductDepth({
      slug: 'smart-auto-plant-watering-system-kit',
      name: 'Smart Auto Plant Watering System Kit',
      productType: 'kit',
    });
    assert.equal(plantDepth.category?.slug, 'esp32-iot');
    assert.ok(
      plantDepth.boxContents.some((item) => /esp32/i.test(item)),
      'Plant kit box contents must explicitly include ESP32'
    );
    assert.ok(
      plantDepth.specs.some((s) => s.label === 'Core Controller' && /esp32/i.test(s.value)),
      'Plant kit Core Controller spec must specify ESP32'
    );

    const arduinoKitCat = getSeoCategoryBySlug('kit', 'arduino')!;
    const esp32KitCat = getSeoCategoryBySlug('kit', 'esp32-iot')!;
    const displaysCat = getSeoCategoryBySlug('part', 'displays-modules')!;
    const motorsCat = getSeoCategoryBySlug('part', 'motors-drivers')!;

    assert.equal(
      matchesPrimarySeoCategory(
        { slug: 'smart-auto-plant-watering-system-kit', productType: 'kit', category: 'Arduino' },
        esp32KitCat,
        'kit'
      ),
      true
    );
    assert.equal(
      matchesPrimarySeoCategory(
        { slug: 'smart-auto-plant-watering-system-kit', productType: 'kit', category: 'Arduino' },
        arduinoKitCat,
        'kit'
      ),
      false
    );
    assert.equal(
      matchesPrimarySeoCategory(
        { slug: 'smart-ultrasonic-parking-assistant-arduino-uno', productType: 'kit', name: 'Smart Ultrasonic Parking Assistant' },
        arduinoKitCat,
        'kit'
      ),
      true
    );
    assert.equal(
      matchesPrimarySeoCategory(
        { slug: 'smart-ultrasonic-parking-assistant-arduino-uno', productType: 'kit', name: 'Smart Ultrasonic Parking Assistant' },
        esp32KitCat,
        'kit'
      ),
      false
    );
    assert.equal(getPrimarySeoCategory({ slug: 'active-buzzer', productType: 'part' })?.slug, 'displays-modules');
    assert.equal(matchesPrimarySeoCategory({ slug: 'active-buzzer', productType: 'part' }, displaysCat, 'part'), true);
    assert.equal(matchesPrimarySeoCategory({ slug: 'active-buzzer', productType: 'part' }, motorsCat, 'part'), false);
  });
});
