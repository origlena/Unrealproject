import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';
import { normalizeItemList, normalizeSpecs } from '../utils/catalog';
import { computeShippingFee, FREE_SHIPPING_THRESHOLD } from '../utils/shipping';
import { CONCEPT_IMAGE_LABEL } from '../config/conceptPartsManifest';

const require = createRequire(import.meta.url);

async function loadBundledProductDetailHarness() {
  const entry = `
    const React = require('react');
    const { renderToString } = require('react-dom/server');
    const { AuthProvider } = require('./src/context/AuthContext.tsx');
    const { CartProvider } = require('./src/context/CartContext.tsx');
    const { WishlistProvider } = require('./src/context/WishlistContext.tsx');
    const { ProductDetailPage } = require('./src/pages/ProductDetailPage.tsx');
    const { normalizeProductRecord } = require('./src/services/productService.ts');
    const { normalizeProjectRecord } = require('./src/services/projectService.ts');
    const { projectShopIntegrationService } = require('./src/services/projectShopIntegrationService.ts');
    const { BRAND } = require('./src/config/brand.ts');

    function renderProductPage(slug, ssrPayload) {
      const prevDocument = globalThis.document;
      const prevWindow = globalThis.window;
      const prevLocalStorage = globalThis.localStorage;
      const json = JSON.stringify(ssrPayload);
      const store = new Map();

      globalThis.localStorage = {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); },
        clear: () => { store.clear(); },
      };
      globalThis.document = {
        getElementById: (id) => (id === 'cl-ssr-entity' ? { textContent: json } : null),
      };
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.localStorage,
        location: { pathname: '/product/' + slug, search: '', hash: '', origin: 'https://www.craftolearn.in' },
        scrollTo: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
      };

      try {
        return renderToString(
          React.createElement(
            AuthProvider,
            null,
            React.createElement(
              CartProvider,
              null,
              React.createElement(
                WishlistProvider,
                null,
                React.createElement(ProductDetailPage, { slug, navigate: () => {} })
              )
            )
          )
        );
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
        if (prevWindow === undefined) delete globalThis.window;
        else globalThis.window = prevWindow;
        if (prevLocalStorage === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = prevLocalStorage;
      }
    }

    module.exports = {
      renderProductPage,
      normalizeProductRecord,
      normalizeProjectRecord,
      projectShopIntegrationService,
      BRAND,
    };
  `;

  const built = await esbuild.build({
    stdin: {
      contents: entry,
      resolveDir: process.cwd(),
      sourcefile: 'pdp-crash-harness.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    packages: 'external',
    define: {
      'import.meta.env': JSON.stringify({
        VITE_SHIPPING_SCOPE: 'PAN_INDIA',
        VITE_SITE_URL: 'https://www.craftolearn.in',
        MODE: 'test',
        DEV: false,
        PROD: false,
      }),
    },
    logLevel: 'silent',
  });

  const code = built.outputFiles[0].text;
  const mod = { exports: {} as any };
  const runner = new Function('require', 'module', 'exports', code);
  runner(require, mod, mod.exports);
  return mod.exports as {
    renderProductPage: (slug: string, ssrPayload: unknown) => string;
    normalizeProductRecord: (raw: Record<string, any>) => any;
    normalizeProjectRecord: (raw: Record<string, any>) => any;
    projectShopIntegrationService: {
      getProjectsUsingProduct: (product: any, allProjects: any[]) => any[];
    };
    BRAND: { paymentMethodsLabel: string };
  };
}

test('ProductDetailPage cold-renders plant kit (₹999) and new concept part with dirty SSR object/null fields without crashing', async () => {
  const {
    renderProductPage,
    normalizeProductRecord,
    normalizeProjectRecord,
    projectShopIntegrationService,
    BRAND,
  } = await loadBundledProductDetailHarness();

  // 1. Smart Auto Plant Watering Kit with production-like dirty SSR fields
  const dirtyPlantKitPayload = {
    kind: 'product',
    requestedSlug: 'smart-auto-plant-watering-system-kit',
    canonicalSlug: 'smart-auto-plant-watering-system-kit',
    entity: {
      id: 'prod-plant-kit',
      name: 'Smart Auto Plant Watering System Kit',
      slug: 'smart-auto-plant-watering-system-kit',
      shortDescription: null,
      description: 'Automated soil moisture watering kit powered by Arduino/ESP32.',
      price: 999,
      compareAtPrice: null,
      stock: 4,
      currency: 'INR',
      images: [null, '', '/images/plant-kit.jpg'],
      thumbnail: null,
      productType: 'kit',
      specs: [
        { label: 'Board', value: 'ESP32' },
        { label: 'Pump', value: '5V DC USB' },
        null,
      ],
      includedItems: [
        { name: 'Soil Moisture Sensor', quantity: 1 },
        { name: 'Mini Water Pump', quantity: 1 },
        null,
      ],
      learningOutcomes: null,
      categoryName: 'Project Kits',
      status: 'published',
    },
  };

  const plantHtml = renderProductPage('smart-auto-plant-watering-system-kit', dirtyPlantKitPayload);
  const plantText = plantHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  assert.ok(plantText.includes('Smart Auto Plant Watering System Kit'));
  assert.ok(plantText.includes('₹999'));
  assert.ok(!/\bINR\b/.test(plantText), 'Rendered plant kit page must not contain visible "INR"');
  assert.ok(plantText.includes('Soil Moisture Sensor (1)'));
  assert.ok(plantText.includes('Mini Water Pump (1)'));
  assert.ok(plantText.includes('Board: ESP32'));
  assert.ok(plantText.includes('Pump: 5V DC USB'));
  assert.ok(plantText.includes('Add to Cart'));
  assert.ok(!plantText.includes('Product not found'));
  assert.ok(plantText.includes('Instant UPI'));

  // Checkout total check: ₹999 plant kit -> free shipping (₹0), total ₹999, Instant UPI only
  assert.equal(FREE_SHIPPING_THRESHOLD, 999);
  const shippingFee = computeShippingFee(999);
  assert.equal(shippingFee, 0);
  assert.equal(999 + shippingFee, 999);
  assert.match(BRAND.paymentMethodsLabel, /UPI/i);
  assert.doesNotMatch(BRAND.paymentMethodsLabel, /\bCOD\b/i);

  // 2. New concept part with object specs and null fields
  const dirtyConceptPartPayload = {
    kind: 'product',
    requestedSlug: 'esp32-cam',
    canonicalSlug: 'esp32-cam',
    entity: {
      id: 'part-esp32-cam',
      name: 'ESP32-CAM WiFi Bluetooth Camera Module',
      slug: 'esp32-cam',
      shortDescription: null,
      description: null,
      price: 499,
      compareAtPrice: null,
      stock: 10,
      currency: 'INR',
      images: ['/assets/parts/esp32-cam.svg'],
      thumbnail: null,
      productType: 'part',
      conceptImage: true,
      specs: [
        { label: 'Module', value: 'OV2640 2MP' },
        { label: 'Voltage', value: '5V' },
      ],
      includedItems: null,
      learningOutcomes: null,
      categoryName: 'Boards & Microcontrollers',
      status: 'published',
    },
  };

  const partHtml = renderProductPage('esp32-cam', dirtyConceptPartPayload);
  const partText = partHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  assert.ok(partText.includes('ESP32-CAM WiFi Bluetooth Camera Module'));
  assert.ok(partText.includes('₹499'));
  assert.ok(partText.includes(CONCEPT_IMAGE_LABEL));
  assert.ok(partText.includes('Module: OV2640 2MP'));
  assert.ok(partText.includes('Voltage: 5V'));
  assert.ok(partText.includes('Add to Cart'));
  assert.ok(!/\bINR\b/.test(partText), 'Rendered concept part page must not contain visible "INR"');

  // 3. Normalizer & UsedInProjects null-safety checks
  assert.deepEqual(
    normalizeItemList(['A', null, 42, { name: 'Relay Module', quantity: 2 }, { label: 'Pin', value: 'GPIO2' }]),
    ['A', '42', 'Relay Module (2)', 'Pin: GPIO2']
  );
  assert.deepEqual(normalizeSpecs([{ label: 'Board', value: 'ESP32' }, null]), ['Board: ESP32']);

  const prod = normalizeProductRecord({
    id: 'p1',
    name: 'Test Part',
    slug: 'test-part',
    price: null,
    stock: '10',
    currency: 'INR',
    images: [null, '', '  /img.png  '],
    specs: [{ label: 'Voltage', value: '3.3V' }],
    boxContents: [{ name: 'Board', quantity: 1 }],
    learningOutcomes: [{ title: 'Wiring' }, null],
    status: 'published',
  });
  assert.equal(prod.price, 0);
  assert.equal(prod.stock, 10);
  assert.equal(prod.currency, '₹');
  assert.deepEqual(prod.images, ['/img.png']);
  assert.deepEqual(prod.specs, ['Voltage: 3.3V']);
  assert.deepEqual(prod.includedItems, ['Board (1)']);
  assert.deepEqual(prod.learningOutcomes, ['Wiring']);

  const proj = normalizeProjectRecord({
    id: 'proj-1',
    title: 'Plant Kit',
    slug: 'plant-kit',
    status: 'published',
    requiredComponents: [null, { name: 'ESP32', quantity: 1 }, { name: null }],
    kitContents: [null, { name: 'Pump' }],
    components: [null, 'Soil Sensor'],
    learningObjectives: [null, 'Read ADC'],
  });
  assert.equal(proj.requiredComponents?.length, 1);
  assert.equal(proj.kitContents?.length, 1);
  assert.deepEqual(proj.components, ['Soil Sensor']);
  assert.deepEqual(proj.learningObjectives, ['Read ADC']);

  const matched = projectShopIntegrationService.getProjectsUsingProduct(
    { ...prod, name: 'ESP32' },
    [
      {
        ...proj,
        requiredComponents: [{ name: null as any, quantity: 1, isRequired: true }],
        kitContents: [{ name: null as any, quantity: 1, isIncluded: true }],
        components: [null as any, 'ESP32 DevKit'],
      },
    ]
  );
  assert.equal(matched.length, 1);
});
