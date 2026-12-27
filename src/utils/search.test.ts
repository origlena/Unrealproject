import test from 'node:test';
import assert from 'node:assert/strict';
import { fuzzyFieldScore, matchesFuzzyQuery, recommendKits } from './search.ts';
import type { KitCatalogEntry } from './catalog.ts';

test('fuzzy search matches typos like arduno, esp 32, sensr, and ultrasonc', () => {
  assert.equal(matchesFuzzyQuery(['Arduino Uno Starter Kit', 'Robotics'], 'arduno'), true);
  assert.equal(matchesFuzzyQuery(['ESP32 WiFi IoT Relay Board'], 'esp 32'), true);
  assert.equal(matchesFuzzyQuery(['Ultrasonic Distance Sensor HC-SR04'], 'sensr'), true);
  assert.equal(matchesFuzzyQuery(['Ultrasonic Distance Sensor HC-SR04'], 'ultrasonc'), true);
  assert.equal(matchesFuzzyQuery(['Jumper Wires 40-Pin'], 'bluetooth'), false);
  assert.ok(
    fuzzyFieldScore(['Arduino Uno Kit'], 'arduino') >
      fuzzyFieldScore(['Arduino Uno Kit'], 'arduno')
  );
});

test('recommendKits ranks live kits by level, budget, and goal', () => {
  const sampleKits: KitCatalogEntry[] = [
    {
      key: 'kit-1',
      id: 'kit-1',
      slug: 'smart-iot-esp32',
      title: 'ESP32 Smart Home IoT Kit',
      shortDescription: 'WiFi home automation',
      description: 'Cloud telemetry',
      category: 'IoT',
      difficulty: 'Advanced',
      estimatedBuildTime: '90 mins',
      image: '',
      price: 1699,
      featured: true,
      hasLabGuide: true,
      tags: ['esp32', 'iot', 'wifi'],
      source: 'product',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      key: 'kit-2',
      id: 'kit-2',
      slug: 'school-solar-alarm',
      title: 'Solar Motion Alarm Science Project Kit',
      shortDescription: 'Easy beginner science exhibition kit',
      description: 'No coding needed',
      category: 'Science Fair',
      difficulty: 'Beginner',
      estimatedBuildTime: '45 mins',
      image: '',
      price: 699,
      featured: true,
      hasLabGuide: true,
      tags: ['school', 'science'],
      source: 'product',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
    {
      key: 'kit-3',
      id: 'kit-3',
      slug: 'obstacle-robot-car',
      title: 'Arduino Obstacle Avoiding Robot Car Kit',
      shortDescription: 'Autonomous 2WD ultrasonic rover',
      description: 'L298N motor driver',
      category: 'Robotics',
      difficulty: 'Intermediate',
      estimatedBuildTime: '75 mins',
      image: '',
      price: 1399,
      featured: false,
      hasLabGuide: true,
      tags: ['robot', 'arduino'],
      source: 'product',
      createdAt: '2026-01-03T00:00:00.000Z',
    },
  ];

  const schoolPick = recommendKits(sampleKits, {
    level: 'beginner',
    budget: 'under-1000',
    goal: 'science-fair',
  });
  assert.equal(schoolPick[0]?.slug, 'school-solar-alarm');

  const iotPick = recommendKits(sampleKits, {
    level: 'advanced',
    budget: '1000-2000',
    goal: 'smart-iot',
  });
  assert.equal(iotPick[0]?.slug, 'smart-iot-esp32');
});
