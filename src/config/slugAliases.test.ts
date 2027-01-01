import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveCanonicalSlug,
  getSlugLookupCandidates,
  doesRowMatchSlug,
  isKnownCanonicalOrAliasSlug,
} from './slugAliases';
import { parseSsrEntityPayload, safeDecodeSlug } from '../utils/ssrEntity';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { isParentKitForProject } from '../services/projectShopIntegrationService';
import type { Product, Project } from '../types';

const PRODUCT_CASES = [
  {
    id: 'prod-1',
    name: 'Smart Ultrasonic Parking Assistant Kit',
    urlSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
    dbSlug: 'smart-ultrasonic-parking-assistant',
    price: 1199,
  },
  {
    id: 'prod-2',
    name: 'Smart Auto Plant Watering System Kit',
    urlSlug: 'smart-auto-plant-watering-system-kit',
    dbSlug: 'smart-auto-plant-watering-kit',
    price: 999,
  },
  {
    id: 'prod-3',
    name: 'Arduino Uno R3 Microcontroller Board',
    urlSlug: 'arduino-uno-r3-microcontroller-board',
    dbSlug: 'arduino-uno-r3',
    price: 399,
  },
  {
    id: 'prod-4',
    name: 'Arduino Mega 2560 Prototyping Board',
    urlSlug: 'arduino-mega-2560-prototyping-board',
    dbSlug: 'arduino-mega-2560',
    price: 1299,
  },
  {
    id: 'prod-5',
    name: 'ESP32 NodeMCU Development Board',
    urlSlug: 'esp32-nodemcu-development-board-2',
    dbSlug: 'esp32-devkit-v1',
    price: 499,
  },
] as const;

const PROJECT_CASES = [
  {
    id: 'proj-1',
    title: 'Smart Ultrasonic Parking Assistant',
    urlSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
    dbSlug: 'smart-ultrasonic-parking-assistant',
    price: 1199,
  },
  {
    id: 'proj-2',
    title: 'Smart Auto Plant Watering System',
    urlSlug: 'smart-auto-plant-watering-system-kit',
    dbSlug: 'smart-auto-plant-watering-kit',
    price: 999,
  },
] as const;

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  productService.invalidateCache();
  projectService.invalidateCache();
});

describe('shared slugAliases.ts resolution (5 products + 2 projects)', () => {
  it('resolves canonical slugs, candidates, and doesRowMatchSlug for all 5 products', () => {
    for (const item of PRODUCT_CASES) {
      assert.equal(resolveCanonicalSlug('product', item.dbSlug), item.urlSlug);
      assert.equal(resolveCanonicalSlug('product', item.urlSlug), item.urlSlug);
      assert.ok(isKnownCanonicalOrAliasSlug('product', item.urlSlug));
      assert.ok(isKnownCanonicalOrAliasSlug('product', item.dbSlug));
      const candidates = getSlugLookupCandidates('product', item.urlSlug);
      assert.ok(candidates.includes(item.urlSlug));
      assert.ok(candidates.includes(item.dbSlug));
      assert.ok(doesRowMatchSlug('product', { id: item.id, slug: item.dbSlug }, item.urlSlug));
      assert.ok(doesRowMatchSlug('product', { id: item.id, slug: item.urlSlug }, item.dbSlug));
    }
    assert.equal(isKnownCanonicalOrAliasSlug('product', 'totally-missing-slug-xyz'), false);
    assert.equal(
      doesRowMatchSlug('product', { id: 'p1', slug: 'arduino-uno-r3' }, 'totally-missing-slug-xyz'),
      false
    );
  });

  it('resolves canonical slugs, candidates, and doesRowMatchSlug for both projects', () => {
    for (const item of PROJECT_CASES) {
      assert.equal(resolveCanonicalSlug('project', item.dbSlug), item.urlSlug);
      assert.equal(resolveCanonicalSlug('project', item.urlSlug), item.urlSlug);
      assert.ok(isKnownCanonicalOrAliasSlug('project', item.urlSlug));
      assert.ok(isKnownCanonicalOrAliasSlug('project', item.dbSlug));
      const candidates = getSlugLookupCandidates('project', item.urlSlug);
      assert.ok(candidates.includes(item.urlSlug));
      assert.ok(candidates.includes(item.dbSlug));
      assert.ok(doesRowMatchSlug('project', { id: item.id, slug: item.dbSlug }, item.urlSlug));
      assert.ok(doesRowMatchSlug('project', { id: item.id, slug: item.urlSlug }, item.dbSlug));
    }
    assert.equal(isKnownCanonicalOrAliasSlug('project', 'unknown-project-xyz'), false);
  });
});

describe('client productService & projectService alias lookup against mismatched DB slugs', () => {
  it('resolves all 5 canonical product URLs and rejects invalid slugs', async () => {
    productService.invalidateCache();
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/store/products')) {
        return new Response(
          JSON.stringify({
            items: PRODUCT_CASES.map((p) => ({
              id: p.id,
              name: p.name,
              slug: p.dbSlug,
              price: p.price,
              stock: 5,
              status: 'published',
              productType: p.price >= 999 && p.name.includes('Kit') ? 'kit' : 'part',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    };

    for (const item of PRODUCT_CASES) {
      const found = await productService.getProductBySlug(item.urlSlug);
      assert.ok(found, `Expected productService.getProductBySlug(${item.urlSlug}) to resolve ${item.dbSlug}`);
      assert.equal(found.id, item.id);
      assert.equal(found.price, item.price);

      const cached = productService.getCachedProductBySlug(item.urlSlug);
      assert.ok(cached, `Expected getCachedProductBySlug(${item.urlSlug}) hit`);
      assert.equal(cached.id, item.id);
    }

    const missing = await productService.getProductBySlug('does-not-exist-real-404');
    assert.equal(missing, null);
  });

  it('resolves both canonical project URLs and rejects invalid slugs', async () => {
    projectService.invalidateCache();
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/store/projects')) {
        return new Response(
          JSON.stringify({
            items: PROJECT_CASES.map((p) => ({
              id: p.id,
              title: p.title,
              slug: p.dbSlug,
              price: p.price,
              stock: 5,
              status: 'published',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    };

    for (const item of PROJECT_CASES) {
      const found = await projectService.getProjectBySlug(item.urlSlug);
      assert.ok(found, `Expected projectService.getProjectBySlug(${item.urlSlug}) to resolve ${item.dbSlug}`);
      assert.equal(found.id, item.id);
      assert.equal(found.price, item.price);

      const cached = projectService.getCachedProjectBySlug(item.urlSlug);
      assert.ok(cached, `Expected getCachedProjectBySlug(${item.urlSlug}) hit`);
      assert.equal(cached.id, item.id);
    }

    const missing = await projectService.getProjectBySlug('does-not-exist-project-404');
    assert.equal(missing, null);
  });
});

describe('SSR entity hydration parser & client integration guards', () => {
  it('validates kind and alias-matched slugs in parseSsrEntityPayload', () => {
    const rawProduct = JSON.stringify({
      kind: 'product',
      requestedSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
      canonicalSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
      entity: {
        id: 'prod-1',
        name: 'Smart Ultrasonic Parking Assistant Kit',
        slug: 'smart-ultrasonic-parking-assistant',
        price: 1199,
      },
    });

    const hitCanonical = parseSsrEntityPayload<Record<string, unknown>>(
      rawProduct,
      'product',
      'smart-ultrasonic-parking-assistant-arduino-uno'
    );
    assert.ok(hitCanonical);
    assert.equal(hitCanonical.price, 1199);

    const hitAlias = parseSsrEntityPayload<Record<string, unknown>>(
      rawProduct,
      'product',
      'smart-ultrasonic-parking-assistant'
    );
    assert.ok(hitAlias);

    assert.equal(
      parseSsrEntityPayload(rawProduct, 'project', 'smart-ultrasonic-parking-assistant-arduino-uno'),
      null
    );
    assert.equal(parseSsrEntityPayload(rawProduct, 'product', 'esp32-nodemcu-development-board-2'), null);
    assert.equal(parseSsrEntityPayload('{bad json', 'product', 'smart-ultrasonic-parking-assistant'), null);
    assert.equal(safeDecodeSlug('esp32-nodemcu%2Ddevelopment-board-2'), 'esp32-nodemcu-development-board-2');
    assert.equal(safeDecodeSlug('%E0%A4%A'), '%E0%A4%A');
  });

  it('treats aliased linkedProjectSlug as parent kit in projectShopIntegrationService', () => {
    const prod = {
      id: 'prod-kit',
      name: 'Parking Kit',
      slug: 'smart-ultrasonic-parking-assistant',
      linkedProjectSlug: 'smart-ultrasonic-parking-assistant-arduino-uno',
    } as Product;
    const proj = {
      id: 'proj-kit',
      title: 'Parking Assistant',
      slug: 'smart-ultrasonic-parking-assistant',
    } as Project;
    assert.equal(isParentKitForProject(prod, proj), true);
  });

  it('wires all client slug lookup surfaces to shared slugAliases.ts and SSR hydration', () => {
    const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    const filesUsingAliases = [
      'src/pages/ProductDetailPage.tsx',
      'src/pages/ProjectDetailPage.tsx',
      'src/pages/GuideDetailPage.tsx',
      'src/pages/LearnPage.tsx',
      'src/pages/DirectKitOrderPage.tsx',
      'src/components/account/WishlistTab.tsx',
      'src/services/projectShopIntegrationService.ts',
    ];
    for (const file of filesUsingAliases) {
      assert.ok(read(file).includes('slugAliases'), `Expected ${file} to use shared slugAliases.ts`);
    }
    assert.ok(read('src/pages/ProductDetailPage.tsx').includes('readSsrEntity'));
    assert.ok(read('src/pages/ProjectDetailPage.tsx').includes('readSsrEntity'));
  });
});
