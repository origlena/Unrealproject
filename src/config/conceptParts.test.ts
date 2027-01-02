import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CONCEPT_IMAGE_LABEL,
  CONCEPT_IMAGE_SHORT_LABEL,
  CONCEPT_PARTS_MANIFEST,
  getConceptPartBySlug,
  isConceptImageProduct,
} from './conceptPartsManifest';

const EXPECTED_SLUGS = [
  'arduino-nano-r3-ch340',
  'arduino-pro-mini',
  'esp8266-nodemcu',
  'esp32-cam',
  'raspberry-pi-pico',
  'atmega328p',
  'ch340-usb-ttl',
  'stm32-blue-pill',
  'dht11-sensor',
  'dht22-sensor',
  'hc-sr04-ultrasonic-sensor',
  'pir-motion-sensor',
  'mq2-gas-sensor',
  'mq135-air-quality-sensor',
  'soil-moisture-sensor-module',
  'ldr-module',
  'ir-obstacle-sensor',
  'bmp280-sensor',
  'mpu6050-sensor',
  'rfid-rc522',
  'sg90-servo-motor',
  'mg996r-servo-motor',
  'bo-dc-gear-motor',
  'l298n-motor-driver',
  'l293d-motor-module',
  '28byj48-stepper-uln2003',
  'ssd1306-oled-display',
  'lcd-16x2-i2c',
  '7-segment-module',
  'active-buzzer',
  'rgb-led-module',
  'mb102-breadboard',
  'jumper-wires-40pc',
  'resistor-kit',
  'led-kit',
  'push-button-kit',
  'relay-module-1ch-5v',
  'lm2596-buck-converter',
  '18650-battery-holder',
  'digital-multimeter',
] as const;

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const rootDir = process.cwd();
const partsDir = path.join(rootDir, 'public', 'assets', 'parts');

test('manifest contains exactly the 40 requested unique part slugs with stock 10', () => {
  assert.equal(EXPECTED_SLUGS.length, 40);
  assert.equal(CONCEPT_PARTS_MANIFEST.length, 40);

  const manifestSlugs = CONCEPT_PARTS_MANIFEST.map((entry) => entry.slug);
  assert.equal(new Set(manifestSlugs).size, 40);
  assert.deepEqual([...manifestSlugs].sort(), [...EXPECTED_SLUGS].sort());

  for (const entry of CONCEPT_PARTS_MANIFEST) {
    assert.equal(entry.stock, 10, `${entry.slug} should have stock 10`);
    assert.equal(entry.conceptImage, true, `${entry.slug} should set conceptImage: true`);
    assert.equal(
      entry.imageUrl,
      `/assets/parts/${entry.slug}.svg`,
      `${entry.slug} should point to /assets/parts/${entry.slug}.svg`
    );
  }
});

test('all 40 SVG concept assets exist, are safe, and contain readable name and concept label', () => {
  const diskFiles = fs
    .readdirSync(partsDir)
    .filter((f) => f.endsWith('.svg'))
    .sort();
  assert.deepEqual(
    diskFiles,
    [...EXPECTED_SLUGS].map((s) => `${s}.svg`).sort(),
    'public/assets/parts should contain exactly the 40 expected SVG files'
  );

  for (const entry of CONCEPT_PARTS_MANIFEST) {
    const filePath = path.join(partsDir, `${entry.slug}.svg`);
    assert.equal(fs.existsSync(filePath), true, `Missing SVG for ${entry.slug}`);
    const content = fs.readFileSync(filePath, 'utf8');

    assert.match(content, /^\s*<svg[\s>]/, `${entry.slug} should start with <svg>`);
    assert.match(content, /<\/svg>\s*$/, `${entry.slug} should end with </svg>`);
    assert.doesNotMatch(content, /<script[\s>]/i, `${entry.slug} must not contain <script>`);
    assert.equal(
      content.includes(entry.name) || content.includes(escapeXml(entry.name)),
      true,
      `${entry.slug} SVG must include readable item name "${entry.name}"`
    );
    assert.equal(
      content.includes(CONCEPT_IMAGE_SHORT_LABEL),
      true,
      `${entry.slug} SVG must include "${CONCEPT_IMAGE_SHORT_LABEL}"`
    );
    assert.equal(
      content.includes(CONCEPT_IMAGE_LABEL),
      true,
      `${entry.slug} SVG must include "${CONCEPT_IMAGE_LABEL}"`
    );
  }
});

test('conceptImage helpers handle true, snake_case, false, and empty values', () => {
  assert.equal(isConceptImageProduct({ conceptImage: true }), true);
  assert.equal(isConceptImageProduct({ concept_image: true }), true);
  assert.equal(isConceptImageProduct({ conceptImage: false }), false);
  assert.equal(isConceptImageProduct({}), false);
  assert.equal(isConceptImageProduct(null), false);
  assert.equal(isConceptImageProduct(undefined), false);

  assert.equal(getConceptPartBySlug('ESP32-CAM')?.name, 'ESP32-CAM Vision Module');
  assert.equal(getConceptPartBySlug('does-not-exist'), undefined);
});

test('product UI, mapper, SSR, and Vercel cache headers wire conceptImage cleanly', () => {
  assert.equal(CONCEPT_IMAGE_LABEL, 'Concept image — actual product photo coming soon');

  const partCard = fs.readFileSync(path.join(rootDir, 'src', 'components', 'shop', 'PartCard.tsx'), 'utf8');
  assert.doesNotMatch(partCard, /isConceptImageProduct\(product\)/);
  assert.doesNotMatch(partCard, /CONCEPT_IMAGE_LABEL/);

  const productDetail = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'ProductDetailPage.tsx'), 'utf8');
  assert.doesNotMatch(productDetail, /isConceptImageProduct\(product\)/);
  assert.doesNotMatch(productDetail, /CONCEPT_IMAGE_LABEL/);

  const productService = fs.readFileSync(path.join(rootDir, 'src', 'services', 'productService.ts'), 'utf8');
  assert.match(productService, /conceptImage:\s*Boolean\(data\.conceptImage\s*\?\?\s*data\.concept_image\)/);

  const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
  assert.match(serverSrc, /conceptImage:\s*Boolean\(d\.conceptImage\s*\?\?\s*d\.concept_image\)/);
  assert.match(serverSrc, /assets\$\{path\.sep\}parts\$\{path\.sep\}/);

  const vercelJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8')) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const assetsIdx = vercelJson.headers.findIndex((h) => h.source === '/assets/(.*)');
  const partsIdx = vercelJson.headers.findIndex((h) => h.source === '/assets/parts/(.*)');
  assert.ok(assetsIdx >= 0, 'vercel.json should keep /assets/(.*) cache header');
  assert.ok(partsIdx > assetsIdx, '/assets/parts/(.*) must appear after /assets/(.*) to override it');
  const partsCache = vercelJson.headers[partsIdx].headers.find((h) => h.key === 'Cache-Control')?.value ?? '';
  assert.match(partsCache, /max-age=604800/);
  assert.doesNotMatch(partsCache, /immutable/);

  // Every concept part also has a matching PNG raster fallback for Google Merchant Center
  for (const entry of CONCEPT_PARTS_MANIFEST) {
    const pngPath = path.join(partsDir, `${entry.slug}.png`);
    assert.equal(fs.existsSync(pngPath), true, `Missing PNG fallback for ${entry.slug}`);
  }
});
