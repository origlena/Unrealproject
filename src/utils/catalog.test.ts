import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCatalog,
  extractProductSpecs,
  normalizeSpecs,
  normalizeTags,
  safeNumber,
  safeString,
  safeTimestampMs,
} from './catalog';

test('normalizeSpecs handles strings, objects, label/value arrays, and nullish values safely', () => {
  assert.deepEqual(normalizeSpecs(null), []);
  assert.deepEqual(normalizeSpecs(undefined), []);
  assert.deepEqual(normalizeSpecs('3.3V, Wi-Fi | Dual-Core • USB-C'), [
    '3.3V',
    'Wi-Fi',
    'Dual-Core',
    'USB-C',
  ]);
  assert.deepEqual(
    normalizeSpecs([
      { label: 'MCU', value: 'ESP32' },
      { name: 'Voltage', val: '3.3V' },
      'I2C',
      null,
      123,
    ]),
    ['MCU: ESP32', 'Voltage: 3.3V', 'I2C', '123']
  );
  assert.deepEqual(normalizeSpecs({ voltage: '5V', protocol: 'I2C' }), [
    'voltage: 5V',
    'protocol: I2C',
  ]);
});

test('extractProductSpecs and normalizeTags survive malformed product records', () => {
  assert.deepEqual(extractProductSpecs(null), []);
  assert.deepEqual(normalizeTags(null), []);
  assert.deepEqual(normalizeTags('arduino, uno, starter'), ['arduino', 'uno', 'starter']);

  const specsFromText = extractProductSpecs({
    name: { bad: true } as any,
    shortDescription: '5V I2C Ultrasonic Rangefinder',
    categoryName: 42 as any,
    specs: { Bus: 'I2C', Supply: '5V' } as any,
  });
  assert.deepEqual(specsFromText, ['Bus: I2C', 'Supply: 5V']);

  const fallbackSpecs = extractProductSpecs({
    name: 'ESP32 DevKit USB-C 3.3V Board',
    specs: null as any,
    tags: undefined,
  });
  assert.deepEqual(fallbackSpecs, ['3.3V', 'USB-C', 'ESP32']);
});

test('classifyCatalog handles empty, null elements, and mixed malformed Supabase rows', () => {
  const emptyResult = classifyCatalog([], [], []);
  assert.deepEqual(emptyResult.kits, []);
  assert.deepEqual(emptyResult.parts, []);
  assert.deepEqual(emptyResult.partCategories, []);
  assert.deepEqual(emptyResult.kitCategories, []);

  const malformedProducts: any[] = [
    null,
    undefined,
    {
      id: 'part-1',
      name: 'ESP32-WROOM-32',
      slug: 'esp32-wroom',
      price: '449',
      compareAtPrice: null,
      stock: '15',
      categoryId: 'cat-mcu',
      categoryName: 'Microcontrollers',
      product_type: 'part',
      specs: { Supply: '3.3V', Wireless: 'Wi-Fi' },
      tags: 'esp32, iot',
      status: 'published',
      createdAt: 'not-a-date',
    },
    {
      id: 'part-2',
      name: null,
      slug: '',
      price: null,
      stock: undefined,
      categoryName: 999,
      specs: [{ label: 'Protocol', value: 'I2C' }],
      status: 'published',
    },
    {
      id: 'kit-1',
      name: 'Smart Plant IoT Kit',
      slug: 'smart-plant-iot-kit',
      price: 1499,
      stock: 5,
      categoryName: 'IoT Kits',
      product_type: 'kit',
      status: 'published',
      createdAt: '2026-01-15T10:00:00.000Z',
    },
  ];

  const malformedProjects: any[] = [
    null,
    {
      id: 'proj-1',
      title: 'Radar Obstacle System',
      slug: 'radar-obstacle',
      category: 'Robotics',
      skills: 'Arduino, Servo, Ultrasonic',
      concepts: null,
      status: 'published',
      createdAt: '2026-02-01T00:00:00.000Z',
    },
  ];

  const classified = classifyCatalog(malformedProducts, malformedProjects, [
    { id: 'cat-mcu', name: 'Microcontrollers', slug: 'mcu', status: 'active', createdAt: '' },
  ]);

  assert.equal(classified.parts.length, 2);
  assert.equal(classified.kits.length, 2);
  assert.equal(classified.parts[0].price, 449);
  assert.equal(classified.parts[0].stock, 15);
  assert.deepEqual(classified.parts[0].specs, ['Supply: 3.3V', 'Wireless: Wi-Fi', 'esp32']);
  assert.equal(classified.parts[1].name, 'Hardware Component');
  assert.equal(classified.parts[1].price, 0);
  assert.equal(classified.parts[1].stock, 0);
  assert.equal(classified.partCategories.length, 2);
  assert.equal(classified.kitCategories.length, 2);
});

test('safeString, safeNumber, and safeTimestampMs guard non-primitive inputs', () => {
  assert.equal(safeString(null, 'fallback'), 'fallback');
  assert.equal(safeString({ foo: 1 }, 'fallback'), 'fallback');
  assert.equal(safeString(42), '42');
  assert.equal(safeNumber(undefined, 10), 10);
  assert.equal(safeNumber(Number.NaN, 10), 10);
  assert.equal(safeNumber('299.5', 0), 299.5);
  assert.equal(safeTimestampMs('invalid-date'), 0);
  assert.ok(safeTimestampMs('2026-05-01T00:00:00Z') > 0);
});
