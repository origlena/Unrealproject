import test from 'node:test';
import assert from 'node:assert/strict';
import { extractWiringChecklist } from './workbench.ts';
import type { Project } from '../types/index.ts';

test('extractWiringChecklist parses wiring diagram connections and free-text instructions', () => {
  const withDiagram = {
    id: 'p1',
    slug: 'radar-kit',
    title: 'Ultrasonic Radar',
    interactiveWiringDiagram: {
      nodes: [],
      connections: [
        {
          id: 'c1',
          from: 'HC-SR04',
          fromPin: 'VCC',
          to: 'Arduino',
          toPin: '5V',
          wireColor: 'red',
          notes: 'Power ultrasonic sensor',
        },
        {
          id: 'c2',
          from: 'HC-SR04',
          fromPin: 'TRIG',
          to: 'Arduino',
          toPin: 'D9',
          wireColor: 'blue',
        },
      ],
    },
  } as unknown as Project;

  const diagramItems = extractWiringChecklist(withDiagram);
  assert.equal(diagramItems.length, 2);
  assert.equal(diagramItems[0].fromPin, 'HC-SR04:VCC');
  assert.equal(diagramItems[0].toPin, 'Arduino:5V');
  assert.equal(diagramItems[1].label, 'Connect HC-SR04:TRIG to Arduino:D9');

  const textOnly = {
    id: 'p2',
    slug: 'led-kit',
    title: 'Blink Kit',
    wiringInformation: {
      instructions: '1. VCC -> 5V on Arduino\n2. GND -> GND rail\n3. LED Anode -> D13',
    },
  } as unknown as Project;

  const parsedText = extractWiringChecklist(textOnly);
  assert.equal(parsedText.length, 3);
  assert.equal(parsedText[0].fromPin, 'VCC');
  assert.equal(parsedText[0].toPin, '5V on Arduino');
  assert.equal(parsedText[2].fromPin, 'LED Anode');
  assert.equal(parsedText[2].toPin, 'D13');
});
