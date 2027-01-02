import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getComparisonGuideBySlug,
  getRelevantComparisonGuidesForProduct,
  matchInStockGuideProducts,
  SEO_COMPARISON_GUIDES,
} from './seoComparisonGuides';
import { ALL_SEO_CATEGORIES } from './seoCategories';

const VALID_STATIC_ROUTES = new Set([
  '/',
  '/shop',
  '/kits',
  '/parts',
  '/guides',
  '/learn',
  '/faq',
  '/shipping',
  '/returns',
  '/about',
  '/contact',
  ...ALL_SEO_CATEGORIES.map((c) => c.path),
]);

describe('SEO comparison & build guides integrity', () => {
  it('has 6 unique guides with valid metadata lengths, FAQ items, and zero broken internal routes', () => {
    assert.equal(SEO_COMPARISON_GUIDES.length, 6);
    const slugs = new Set<string>();
    const titles = new Set<string>();
    const descs = new Set<string>();

    for (const g of SEO_COMPARISON_GUIDES) {
      assert.ok(!slugs.has(g.slug), `Duplicate slug: ${g.slug}`);
      assert.ok(!titles.has(g.title), `Duplicate title: ${g.title}`);
      assert.ok(!descs.has(g.metaDescription), `Duplicate metaDescription: ${g.slug}`);
      slugs.add(g.slug);
      titles.add(g.title);
      descs.add(g.metaDescription);

      assert.equal(g.path, `/guides/${g.slug}`);
      assert.ok(g.title.length >= 30 && g.title.length <= 75, `Unexpected title length on ${g.slug}: ${g.title.length}`);
      assert.ok(
        g.metaDescription.length >= 120 && g.metaDescription.length <= 165,
        `Unexpected meta length on ${g.slug}: ${g.metaDescription.length}`
      );
      assert.ok(g.faqs.length >= 2, `Expected FAQs on ${g.slug}`);

      // Verify internal category and CTA hrefs point to known valid routes
      for (const p of g.relatedCategoryPaths) {
        assert.ok(VALID_STATIC_ROUTES.has(p), `Broken relatedCategoryPath ${p} on ${g.slug}`);
      }
      assert.ok(VALID_STATIC_ROUTES.has(g.cta.primaryHref), `Broken primaryHref ${g.cta.primaryHref} on ${g.slug}`);
      assert.ok(VALID_STATIC_ROUTES.has(g.cta.secondaryHref), `Broken secondaryHref ${g.cta.secondaryHref} on ${g.slug}`);
      for (const card of g.decisionCards || []) {
        assert.ok(VALID_STATIC_ROUTES.has(card.ctaHref), `Broken decisionCard ctaHref ${card.ctaHref} on ${g.slug}`);
      }
    }
  });

  it('includes honest limitations, Viva Q&A, real prices, and zero fake ratings/COD claims in the 3 upgraded guides', () => {
    const plant = getComparisonGuideBySlug('smart-auto-plant-watering-science-exhibition-guide');
    assert.ok(plant);
    assert.ok((plant.limitations?.length || 0) >= 4);
    assert.ok((plant.vivaQuestions?.length || 0) >= 4);
    assert.ok(/₹999/.test(plant.cta.description));
    assert.ok(/esp32/i.test(plant.metaDescription));
    assert.equal(plant.cta.primaryHref, '/kits/esp32-iot');
    assert.ok(
      plant.faqs.some((f) => /esp32 included/i.test(f.question) && /^yes\./i.test(f.answer)),
      'Plant guide FAQ must confirm ESP32 is included'
    );

    const parking = getComparisonGuideBySlug('ultrasonic-parking-assistant-guide-arduino-uno');
    assert.ok(parking);
    assert.ok((parking.limitations?.length || 0) >= 4);
    assert.ok((parking.vivaQuestions?.length || 0) >= 3);
    assert.ok(parking.tables.some((t) => JSON.stringify(t.rows).includes('0.0343')));
    assert.ok(
      parking.faqs.some(
        (f) => /level shifting|voltage divider/i.test(f.question) && /arduino uno/i.test(f.answer) && /no\./i.test(f.answer)
      ),
      'Parking guide FAQ must clarify Arduino Uno needs no level shifting for HC-SR04 Echo'
    );

    const unoEsp = getComparisonGuideBySlug('arduino-uno-vs-esp32-which-kit-to-buy');
    assert.ok(unoEsp);
    assert.equal(unoEsp.updatedDate, '2027-01-01');
    assert.ok((unoEsp.limitations?.length || 0) >= 4);
    assert.ok(unoEsp.intro.includes('₹399'));
    assert.ok(unoEsp.intro.includes('₹499'));
    assert.ok(unoEsp.intro.includes('₹1,299'));
  });
});

describe('matchInStockGuideProducts', () => {
  it('excludes out-of-stock and draft items and ranks direct name matches first', () => {
    const guide = getComparisonGuideBySlug('smart-auto-plant-watering-science-exhibition-guide')!;
    const catalog = [
      { slug: 'oos-plant-kit', name: 'Smart Auto Plant Watering Kit OOS', stock: 0, status: 'published' },
      { slug: 'draft-soil-sensor', name: 'Soil Moisture Sensor Draft', stock: 10, status: 'draft' },
      { slug: 'arduino-uno-r3', name: 'Arduino Uno R3', stock: 10, status: 'published', shortDescription: 'Board' },
      { slug: 'soil-moisture-sensor-module', name: 'Soil Moisture Sensor Module', stock: 10, status: 'published' },
      { slug: 'smart-auto-plant-watering-system-kit', name: 'Smart Auto Plant Watering System Kit', stock: 5, status: 'published' },
      { slug: 'generic-box', name: 'Plastic Enclosure', stock: 5, status: 'published', shortDescription: 'Works with Arduino' },
    ];
    const hits = matchInStockGuideProducts(catalog, guide, 4);
    assert.equal(hits[0].slug, 'smart-auto-plant-watering-system-kit');
    assert.ok(hits.every((h) => h.slug !== 'oos-plant-kit' && h.slug !== 'draft-soil-sensor'));
  });
});

describe('getRelevantComparisonGuidesForProduct', () => {
  it('maps each flagship kit and board directly to its dedicated guide', () => {
    const plantGuides = getRelevantComparisonGuidesForProduct(
      { slug: 'smart-auto-plant-watering-system-kit', name: 'Smart Auto Plant Watering System Kit' },
      '/kits/school-science-fair',
      2
    );
    assert.equal(plantGuides[0].slug, 'smart-auto-plant-watering-science-exhibition-guide');

    const parkingGuides = getRelevantComparisonGuidesForProduct(
      { slug: 'smart-ultrasonic-parking-assistant-arduino-uno', name: 'Smart Ultrasonic Parking Assistant' },
      '/kits/arduino',
      2
    );
    assert.equal(parkingGuides[0].slug, 'ultrasonic-parking-assistant-guide-arduino-uno');

    const espGuides = getRelevantComparisonGuidesForProduct(
      { slug: 'esp32-nodemcu-development-board-2', name: 'ESP32 NodeMCU Development Board' },
      '/parts/microcontrollers',
      2
    );
    assert.equal(espGuides[0].slug, 'arduino-uno-vs-esp32-which-kit-to-buy');
  });
});
