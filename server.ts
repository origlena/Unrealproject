import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import {
  AuthenticatedRequest,
  createRateLimiter,
  createRequireAuth,
  isUserAdmin,
  requireAdmin,
  TokenVerifier,
} from "./server/lib/authMiddleware";
import {
  createServerOrder,
  finalizePaidOrder,
  formatPublicTrackingResponse,
  getOrCreateRazorpayOrder,
  markOrderPaymentFailed,
  verifyTrackingOwnership,
} from "./server/lib/orders";
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "./server/lib/razorpay";
import {
  issueCertificateServer,
  revokeCertificateServer,
  verifyCertificateServer,
} from "./server/lib/certificates";
import { getAdminAuth } from "./server/lib/firebaseAdmin";
import {
  getSupabaseAdmin,
  getSupabaseKeyMode,
  isSupabaseConfigured,
  isSupabaseMissingTableError,
  isSupabasePermissionError,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from "./server/lib/supabaseAdmin";
import { createStoreRouter } from "./server/lib/storeRouter";

function logDbRouteError(context: string, err: any) {
  if (err instanceof SupabaseConfigError || err?.status === 503) {
    console.error(`[${context}] ${err.message}`);
    return;
  }
  if (isSupabaseMissingTableError(err)) {
    console.error(
      `[${context}] Supabase table missing. Run supabase/schema.sql in your Supabase SQL Editor.`
    );
    return;
  }
  if (isSupabasePermissionError(err)) {
    console.error(
      `[${context}] Supabase permission denied (42501). Run the latest supabase/schema.sql (with explicit GRANT statements) and verify SUPABASE_SECRET_KEY (sb_secret_...).`
    );
    return;
  }
  console.error(`${context}:`, err);
}

function fallbackProductParse(prompt: string) {
  const lines = prompt.split('\n').map(l => l.trim()).filter(Boolean);
  const title = lines[0] || 'AI Generated STEM Kit';
  const priceMatch = prompt.match(/₹\s*([\d,]+)/) || prompt.match(/(\d+)\s*(rs|inr|rupees)/i);
  const price = priceMatch ? parseInt(priceMatch[1].replace(/,/g, ''), 10) : 1499;

  return {
    name: title.length > 50 ? title.substring(0, 47) + '...' : title,
    shortDescription: prompt.substring(0, 150),
    description: prompt,
    price: isNaN(price) ? 1499 : price,
    compareAtPrice: (isNaN(price) ? 1499 : price) + 500,
    difficulty: 'Intermediate',
    recommendedClass: 'Class 6 - 10',
    estimatedBuildTime: '60 mins',
    thumbnail: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80',
    includedItems: ['Microcontroller board', 'Sensor modules', 'Jumper wires & breadboard', 'Chassis / mechanical parts'],
    learningOutcomes: ['Understand core sensor interfacing', 'Circuit wiring & assembly', 'Basic microcontroller programming'],
  };
}

function fallbackProjectParse(prompt: string) {
  const lines = prompt.split('\n').map(l => l.trim()).filter(Boolean);
  const title = lines[0] || 'AI Generated STEM Project';

  return {
    title: title.length > 60 ? title.substring(0, 57) + '...' : title,
    description: prompt,
    difficulty: 'Intermediate',
    estimatedTime: '2 - 3 Hours',
    recommendedAge: 'Age 11+',
    components: ['Microcontroller', 'Sensors', 'Actuators / Motors', 'Connecting Wires'],
    learningObjectives: ['Build real hardware circuits', 'Write control code', 'Analyze sensor feedback loops'],
    thumbnail: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80',
    modules: {
      introduction: { title: 'Project Overview', content: prompt },
      assembly: {
        title: 'Mechanical Assembly',
        steps: [
          { stepNumber: 1, title: 'Unboxing & Preparation', instructions: 'Lay out all components and inspect the sensor and microcontroller modules.', tip: 'Ensure proper ESD precautions.' },
          { stepNumber: 2, title: 'Chassis & Hardware Mounting', instructions: 'Secure the components to the base plate using nylon spacers and screws.', tip: 'Do not overtighten acrylic screws.' }
        ]
      },
      wiring: {
        title: 'Circuit Connections & Pinout',
        connections: [
          { fromComponent: 'Microcontroller', fromPin: '5V', toComponent: 'Sensor', toPin: 'VCC', notes: 'Power rail' },
          { fromComponent: 'Microcontroller', fromPin: 'GND', toComponent: 'Sensor', toPin: 'GND', notes: 'Common ground' }
        ]
      },
      code: {
        title: 'Microcontroller Code',
        language: 'cpp',
        codeSnippet: `// AI Generated Starter Code\nvoid setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  // Main control loop\n  delay(100);\n}`,
        explanation: 'Standard initialization and sensor polling loop.'
      },
      howItWorks: {
        title: 'Working Principle & Physics',
        scientificPrinciple: 'Signal transduction, analog-to-digital conversion, and closed-loop feedback control.',
        realWorldApplications: ['Industrial automation', 'Smart robotics', 'IoT environmental monitoring']
      }
    }
  };
}

function fallbackStructuredProjectProposal(prompt: string, options?: any) {
  const lines = prompt.split('\n').map(l => l.trim()).filter(Boolean);
  const rawTitle = lines[0] || 'Autonomous STEM Smart Kit';
  const cleanTitle = rawTitle.replace(/^(create|build|make|generate)\s+/i, '').replace(/(\.|\!)$/, '');
  const title = cleanTitle.length > 50 ? cleanTitle.substring(0, 47) + '...' : cleanTitle;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const platform = options?.platform || 'Arduino Uno / Nano (ATmega328P)';
  const selectedClass = options?.selectedClass || 'Class 8 - 10 (Age 13+)';
  const difficulty = options?.difficulty || 'Intermediate';

  const requiredComponents = [
    { name: `${platform} Microcontroller Board`, quantity: 1, purpose: 'Core programmable processing unit and I/O interface', isRequired: true, estimatedUnitCost: 450, status: 'in_inventory' },
    { name: 'Dual H-Bridge Motor / Actuator Driver Module (L298N)', quantity: 1, purpose: 'Inductive load driving and direction/speed control', isRequired: true, estimatedUnitCost: 180, status: 'in_inventory' },
    { name: 'Ultrasonic Distance Ranging Sensor (HC-SR04)', quantity: 1, purpose: 'Non-contact obstacle detection transducer (2cm - 400cm)', isRequired: true, estimatedUnitCost: 95, status: 'in_inventory' },
    { name: 'Laser-Cut Acrylic Chassis Platform with Hardware', quantity: 1, purpose: 'Structural mounting baseplate with standoffs & hardware', isRequired: true, estimatedUnitCost: 220, status: 'new_component' },
    { name: 'TT Geared DC Motors with Rubber Wheels', quantity: 2, purpose: 'High torque 1:48 reduction differential propulsion', isRequired: true, estimatedUnitCost: 140, status: 'in_inventory' },
    { name: 'DuPont Jumper Wire Bundle (M-M, M-F, F-F)', quantity: '20 pcs', purpose: 'Solderless breadboard and pin-to-pin signal connections', isRequired: true, estimatedUnitCost: 65, status: 'in_inventory' },
    { name: '2x 18650 Battery Holder with Switch & DC Jack', quantity: 1, purpose: '7.4V portable DC power supply for motors and logic', isRequired: true, estimatedUnitCost: 90, status: 'in_inventory' },
  ];

  const optionalComponents = [
    { name: 'SG90 9g Micro Servo Motor with Horns', quantity: 1, purpose: '180° sweeping radar pan mechanism for ultrasonic sensor', isRequired: false, estimatedUnitCost: 110, status: 'in_inventory' },
    { name: '0.96 inch I2C OLED Display (128x64)', quantity: 1, purpose: 'Live real-time telemetry, distance readouts & status diagnostics', isRequired: false, estimatedUnitCost: 210, status: 'new_component' },
    { name: 'Active Piezo Buzzer Module', quantity: 1, purpose: 'Acoustic warning tone on obstacle proximity threshold', isRequired: false, estimatedUnitCost: 35, status: 'in_inventory' },
  ];

  const estimatedComponentCost = 1240;
  const estimatedPackagingCost = 150;
  const estimatedMiscCost = 90;
  const estimatedKitCost = estimatedComponentCost + estimatedPackagingCost + estimatedMiscCost;
  const suggestedRetailPrice = 2299;
  const compareAtPrice = 2799;
  const estimatedGrossMarginPercent = Math.round(((suggestedRetailPrice - estimatedKitCost) / suggestedRetailPrice) * 100);

  const pinConnections = [
    { fromComponent: platform, fromPin: 'D5 (PWM)', toComponent: 'Motor Driver', toPin: 'ENA (Speed Motor A)', purpose: 'PWM Speed Control Left Motor', notes: 'Timer0/1 PWM output' },
    { fromComponent: platform, fromPin: 'D6', toComponent: 'Motor Driver', toPin: 'IN1 (Motor A Dir 1)', purpose: 'Direction Control Pin 1', notes: 'Logic HIGH/LOW' },
    { fromComponent: platform, fromPin: 'D7', toComponent: 'Motor Driver', toPin: 'IN2 (Motor A Dir 2)', purpose: 'Direction Control Pin 2', notes: 'Logic HIGH/LOW' },
    { fromComponent: platform, fromPin: 'D8', toComponent: 'Motor Driver', toPin: 'IN3 (Motor B Dir 1)', purpose: 'Direction Control Pin 3', notes: 'Logic HIGH/LOW' },
    { fromComponent: platform, fromPin: 'D9', toComponent: 'Motor Driver', toPin: 'IN4 (Motor B Dir 2)', purpose: 'Direction Control Pin 4', notes: 'Logic HIGH/LOW' },
    { fromComponent: platform, fromPin: 'D10 (PWM)', toComponent: 'Motor Driver', toPin: 'ENB (Speed Motor B)', purpose: 'PWM Speed Control Right Motor', notes: 'Timer1 PWM output' },
    { fromComponent: platform, fromPin: 'D11', toComponent: 'HC-SR04 Sensor', toPin: 'Trig Pin', purpose: 'Acoustic Trigger Output Pulse', notes: '10 microsecond pulse' },
    { fromComponent: platform, fromPin: 'D12', toComponent: 'HC-SR04 Sensor', toPin: 'Echo Pin', purpose: 'Time-of-Flight Input Pulse', notes: 'pulseIn() measurement' },
    { fromComponent: platform, fromPin: '5V Rail', toComponent: 'Sensor / Driver Logic', toPin: 'VCC', purpose: '5V Regulated Power Rail', notes: 'Connects to MCU 5V pin' },
    { fromComponent: platform, fromPin: 'GND Rail', toComponent: 'Driver & Battery Pack', toPin: 'GND Common Rail', purpose: 'Common Ground Reference', notes: 'MANDATORY common ground reference' },
  ];

  const draftCode = `// CraftoLearn — ${title}
// Firmware Architecture: Real-time Closed-Loop Obstacle Sensing & Differential Propulsion
// Target Platform: ${platform}
// Verification Status: TEST REQUIRED (AI-Generated Draft Code — verify with physical hardware)

#include <Arduino.h>

// Ultrasonic Sensor Pin Definitions
const int PIN_TRIG = 11;
const int PIN_ECHO = 12;

// Motor Driver Pin Definitions (L298N)
const int PIN_ENA = 5;   // PWM Left Motor Speed
const int PIN_IN1 = 6;   // Left Motor Direction 1
const int PIN_IN2 = 7;   // Left Motor Direction 2
const int PIN_IN3 = 8;   // Right Motor Direction 1
const int PIN_IN4 = 9;   // Right Motor Direction 2
const int PIN_ENB = 10;  // PWM Right Motor Speed

// Threshold Constants
const int DISTANCE_THRESHOLD_CM = 20;
const int BASE_MOTOR_SPEED = 180;      // 0 - 255 PWM
const int TURN_MOTOR_SPEED = 200;

void setup() {
  Serial.begin(9600);
  while (!Serial && millis() < 2000); // Allow USB initialization

  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);

  pinMode(PIN_ENA, OUTPUT);
  pinMode(PIN_IN1, OUTPUT);
  pinMode(PIN_IN2, OUTPUT);
  pinMode(PIN_IN3, OUTPUT);
  pinMode(PIN_IN4, OUTPUT);
  pinMode(PIN_ENB, OUTPUT);

  // Safety initial stop
  stopPropulsion();
  Serial.println(F("CraftoLearn: Initialized successfully. Starting loop..."));
}

long measureDistanceCentimeters() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  // Measure echo pulse width (timeout 30,000 µs = ~5m distance ceiling)
  long durationMicros = pulseIn(PIN_ECHO, HIGH, 30000);
  if (durationMicros == 0) {
    return 400; // Return safe default on timeout
  }
  // Distance (cm) = (Duration * Speed of Sound in air 0.0343 cm/µs) / 2
  return durationMicros * 0.0343 / 2;
}

void driveForward(int speed) {
  analogWrite(PIN_ENA, speed);
  analogWrite(PIN_ENB, speed);
  digitalWrite(PIN_IN1, HIGH);
  digitalWrite(PIN_IN2, LOW);
  digitalWrite(PIN_IN3, HIGH);
  digitalWrite(PIN_IN4, LOW);
}

void executeLeftTurn(int speed) {
  analogWrite(PIN_ENA, speed);
  analogWrite(PIN_ENB, speed);
  digitalWrite(PIN_IN1, LOW);
  digitalWrite(PIN_IN2, HIGH);
  digitalWrite(PIN_IN3, HIGH);
  digitalWrite(PIN_IN4, LOW);
}

void stopPropulsion() {
  digitalWrite(PIN_IN1, LOW);
  digitalWrite(PIN_IN2, LOW);
  digitalWrite(PIN_IN3, LOW);
  digitalWrite(PIN_IN4, LOW);
  analogWrite(PIN_ENA, 0);
  analogWrite(PIN_ENB, 0);
}

void loop() {
  long distanceCm = measureDistanceCentimeters();
  Serial.print(F("Obstacle Distance: "));
  Serial.print(distanceCm);
  Serial.println(F(" cm"));

  if (distanceCm < DISTANCE_THRESHOLD_CM) {
    // Proximity trigger: Stop, pause, then execute collision avoidance maneuver
    stopPropulsion();
    delay(200);
    executeLeftTurn(TURN_MOTOR_SPEED);
    delay(450);
    stopPropulsion();
    delay(100);
  } else {
    driveForward(BASE_MOTOR_SPEED);
  }

  delay(60); // Loop cadence
}`;

  const learningPlan = [
    {
      order: 1,
      id: 'mod-1-intro',
      title: 'Module 1: Project Overview & Scientific Principles',
      type: 'intro',
      published: true,
      estimatedTime: '15 mins',
      content: `Welcome to the ${title} physical build lab! In this lab, students explore sensor transducer physics, Time-of-Flight (ToF) acoustic calculations, pulse-width modulation (PWM) motor control, and closed-loop embedded state management.`,
    },
    {
      order: 2,
      id: 'mod-2-components',
      title: 'Module 2: Bill of Materials & Component Inspection',
      type: 'components',
      published: true,
      estimatedTime: '20 mins',
      content: 'Carefully unpack the physical kit box. Verify every semiconductor module, hardware fastener, sensor header, and acrylic chassis piece against the bill-of-materials checklist before beginning wiring.',
    },
    {
      order: 3,
      id: 'mod-3-assembly',
      title: 'Module 3: Mechanical Assembly & Hardware Mounting',
      type: 'assembly',
      published: true,
      estimatedTime: '45 mins',
      content: 'Follow the mechanical blueprint to securely mount TT DC gear motors, support castor wheels, nylon circuit standoffs, and the main controller platform.',
      steps: [
        { title: 'Mount DC Motors', instruction: 'Fasten the dual TT geared motors into the chassis alignment cutouts using the M3 30mm screws and locknuts.', tips: 'Ensure motor wire terminals face inward towards the central wire routing channel.' },
        { title: 'Install Front Castor Wheel', instruction: 'Mount the omnidirectional front castor ball using four 10mm brass standoffs to ensure a level horizontal chassis plane.', tips: 'Verify free 360-degree rotation of the castor wheel.' },
        { title: 'Fasten Microcontroller & Driver Boards', instruction: 'Secure the controller and motor driver using non-conductive nylon spacers to prevent electrical shorts.', tips: 'Finger-tighten screws to prevent cracking acrylic parts.' }
      ]
    },
    {
      order: 4,
      id: 'mod-4-wiring',
      title: 'Module 4: Circuit Schematic & Pin Connections',
      type: 'wiring',
      published: true,
      estimatedTime: '35 mins',
      content: 'Strictly observe power polarity. Ensure the battery power pack switch is turned OFF before seating any DuPont jumper wires into headers.',
      pinConnections,
    },
    {
      order: 5,
      id: 'mod-5-code',
      title: 'Module 5: Firmware Architecture & Code Upload',
      type: 'programming',
      published: true,
      estimatedTime: '30 mins',
      codeLanguage: 'cpp',
      code: draftCode,
      content: 'Connect the microcontroller via USB, select your COM port in the IDE, and upload the obstacle avoidance control loop. The firmware initializes PWM timers and executes non-blocking sensor sweeps.'
    },
    {
      order: 6,
      id: 'mod-6-testing',
      title: 'Module 6: Calibration, Testing & Quality Assurance',
      type: 'testing',
      published: true,
      estimatedTime: '25 mins',
      content: 'Elevate the chassis so wheels spin freely in the air. Open the Serial Monitor at 9600 baud to verify sensor distance readouts in real-time as objects approach.',
      steps: [
        { title: 'Acoustic Calibration Test', instruction: 'Place an obstacle at 10cm, 20cm, and 30cm and observe Serial Monitor values to verify distance accuracy within +/- 1cm.', tips: 'Hard, flat surfaces give the most reliable acoustic reflection.' },
        { title: 'Differential Drive Rotation Test', instruction: 'Verify both wheels rotate forward simultaneously. If one wheel spins backward, swap its motor terminal wires.', tips: 'Do not adjust code until mechanical polarity is confirmed.' }
      ]
    },
    {
      order: 7,
      id: 'mod-7-troubleshooting',
      title: 'Module 7: Diagnostics & Hardware Troubleshooting',
      type: 'troubleshooting',
      published: true,
      estimatedTime: '20 mins',
      troubleshootingItems: [
        { problem: 'Motors hum but do not turn', possibleCause: 'Battery voltage dropped below 6.5V under load or PWM duty cycle too low', solution: 'Charge/replace batteries and increase initial PWM minimum start value from 150 to 190.' },
        { problem: 'Sensor distance continuously reports 0cm or 400cm', possibleCause: 'Trig and Echo pins inverted or jumper wire loose', solution: 'Double-check Trig -> D11 and Echo -> D12 connections.' },
        { problem: 'Controller resets whenever motors engage', possibleCause: 'Motor inductive kickback and voltage sag pulling MCU 5V rail low', solution: 'Separate motor battery power from MCU logic power, and ensure common GND wire is connected.' }
      ]
    },
    {
      order: 8,
      id: 'mod-8-viva',
      title: 'Module 8: Viva Voce & Conceptual Knowledge Check',
      type: 'viva',
      published: true,
      estimatedTime: '20 mins',
      vivaQuestions: [
        { question: 'Why is an H-Bridge motor driver required instead of powering motors directly from Arduino pins?', answer: 'Microcontroller pins can only safely supply up to 20-40mA of current, whereas DC motors draw between 300mA and 1500mA under stall/load. The H-Bridge amplifies power safely and enables bi-directional current reversal.', concept: 'Inductive Load Amplification & H-Bridge Transistors' },
        { question: 'How is pulse width modulation (PWM) used to control DC motor speed?', answer: 'PWM switches DC voltage ON and OFF at high frequency. By altering the duty cycle (ratio of ON time to total period), the effective average voltage supplied to the motor is adjusted smoothly.', concept: 'Pulse Width Modulation (PWM) & Effective RMS Voltage' },
        { question: 'Explain the Time-of-Flight equation for the HC-SR04 sensor.', answer: 'Distance = (Time * Speed of Sound in Air) / 2. Sound travels at approximately 343 m/s (0.0343 cm/µs). We divide by 2 because the acoustic pulse travels to the obstacle and echoes back.', concept: 'Acoustic Wave Reflection & Time-of-Flight' }
      ]
    },
    {
      order: 9,
      id: 'mod-9-submission',
      title: 'Module 9: Project Demonstration & Certificate Submission',
      type: 'submission',
      published: true,
      estimatedTime: '15 mins',
      content: 'Record a concise 30-45 second video demonstration of your completed project navigating autonomously around obstacles, along with clear photos of your chassis circuit wiring. Upload your submission for mentor evaluation to unlock your verified CraftoLearn certificate!',
      submissionRequirements: {
        requirePhotos: true,
        requireVideo: true,
        requireCodeLink: true,
        requireReflection: true,
        instructions: 'Upload 2 photos of your wired chassis, 1 short video clip demonstrating obstacle avoidance in action, and a brief 2-sentence reflection on what you learned.'
      }
    }
  ];

  return {
    projectInformation: {
      title,
      slug,
      tagline: `Hands-on physical STEM kit for building ${title} with step-by-step interactive lab guidance.`,
      shortDescription: `Complete hands-on STEM project kit for building ${title} with step-by-step digital lab guidance.`,
      description: `The ${title} is an educational hardware kit engineered to teach practical electronics, microcontroller interfacing, embedded programming, and hardware debugging. Everything required to assemble and test the project from scratch is included.`,
      problemStatement: `Students frequently learn coding and physics in isolation. The ${title} bridges this divide by providing tangible hardware where algorithmic logic directly controls physical actuators and responds to sensor feedback.`,
      projectObjective: `To design, assemble, wire, program, and calibrate a fully functional ${title} using real-world engineering methodologies.`,
      targetAge: selectedClass,
      recommendedClass: selectedClass,
      difficulty,
      estimatedBuildTime: options?.estimatedBuildTime || '2 - 3 Hours',
      category: options?.category || 'Robotics & Automation',
      tags: [platform.split(' ')[0], 'STEM Kit', 'Robotics', 'Sensors', 'DIY Hardware', 'Makers'],
      skillsLearned: [
        'Breadboard prototyping and DuPont jumper wire routing',
        'Microcontroller firmware programming and sensor calibration',
        'Time-of-flight acoustic distance calculation & PWM motor driving',
        'Systematic circuit troubleshooting with multimeter and serial telemetry'
      ],
      coverImage: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80'
    },
    technicalOverview: {
      howItWorks: `The system operates as an autonomous closed-loop sensor-controller-actuator loop. The ultrasonic sensor emits periodic 40kHz acoustic bursts. When an obstacle is detected within 20cm, the controller computes the range and modulates the dual H-Bridge motor driver to stop and steer away.`,
      systemArchitecture: {
        input: 'Acoustic Echo Sensor (HC-SR04) + Power Level telemetry',
        processing: `${platform} running 16MHz clock with 10µs trigger interrupt loops`,
        output: 'Dual DC TT Motors driven via L298N H-Bridge with PWM speed control',
        controlLogic: 'Reactive state machine: Forward Drive -> Threshold Trigger -> Emergency Stop -> Left Steer Maneuver -> Resume Scan'
      },
      hardwareSoftwareRelationship: 'Software registers directly control microcontroller PWM timer outputs to adjust motor voltage, while hardware interrupt pulses are measured in microseconds to calculate spatial distance.'
    },
    hardwareArchitecture: {
      microcontroller: platform,
      sensors: ['HC-SR04 Ultrasonic Distance Sensor (2cm - 400cm)', 'Power Rails Voltage Monitor'],
      actuators: ['Dual TT 1:48 Geared DC Motors', 'Optional SG90 Micro Servo Pan-Mechanism'],
      powerRequirements: '7.4V Li-ion Battery Pack (2x 18650) or 9V DC Battery for Motors; 5V Regulated Logic Bus',
      operatingVoltage: '5V DC Logic / 6V-12V Motor Rail',
      electricalConsiderations: 'Inductive motor noise must be isolated using bypass capacitors, and logic ground must share a single reference point with power ground.'
    },
    billOfMaterials: {
      requiredComponents,
      optionalComponents,
    },
    costEstimation: {
      estimatedComponentCost,
      estimatedPackagingCost,
      estimatedMiscCost,
      estimatedKitCost,
      suggestedRetailPrice,
      compareAtPrice,
      estimatedGrossMarginPercent,
      costDisclaimer: 'AI-estimated financial breakdown for development planning. Supplier quotes and actual BOM costs must be reviewed by Admin.',
    },
    circuitPlan: {
      pinConnections,
      powerConsiderations: 'Never connect the 9V/7.4V battery pack directly to the microcontroller 5V pin. Connect external power to the L298N 12V terminal and route the 5V regulated output to the MCU VIN/5V.',
      electricalSafetyNotes: 'Ensure battery power is switched off before modifying breadboard jumper wires. Never connect 5V to GND directly.',
      verificationStatus: 'VERIFY - AI Generated Circuit Suggestion',
    },
    softwarePlan: {
      programmingPlatform: 'Arduino C++ (Arduino IDE 2.x / VS Code PlatformIO)',
      requiredLibraries: ['Arduino.h', 'Wire.h (for optional OLED expansion)'],
      logicOverview: 'Non-blocking ultrasonic pulse measurement followed by threshold comparisons that trigger state transitions in the differential drive motor routines.',
      pseudocode: 'BEGIN LOOP -> Trigger 10us Ultrasonic Pulse -> Read Echo Duration -> Distance = Duration * 0.0343 / 2 -> IF Distance < 20cm THEN Stop -> Turn Left 450ms ELSE Drive Forward -> Delay 50ms -> REPEAT',
      draftCode,
      testingApproach: 'Perform isolated hardware unit tests: first test motor rotation direction, then sensor serial readout accuracy, then combine into closed-loop navigation.',
      verificationStatus: 'TEST REQUIRED - AI Generated Draft Code',
    },
    buildPlan: {
      phases: [
        {
          phaseNumber: 1,
          title: 'Component Inspection & Lab Safety Preparation',
          objective: 'Inspect all semiconductors, chassis elements, and wire headers for physical defects before assembly.',
          requiredComponents: ['All kit contents', 'Safety glasses', 'Anti-static mat'],
          steps: [
            { stepNumber: 1, instruction: 'Unpack the kit and compare parts with the Bill of Materials table.', expectedResult: 'All 7 required items are accounted for.', commonMistake: 'Missing small M3 nuts inside packaging bags.', safetyNote: 'Handle acrylic parts with care to avoid edge scrapes.' }
          ]
        },
        {
          phaseNumber: 2,
          title: 'Mechanical Chassis & Motor Assembly',
          objective: 'Build rigid structural drive platform with differential motor mounts.',
          requiredComponents: ['Acrylic chassis', '2x TT Motors', 'Castor wheel', 'Screws & Standoffs'],
          steps: [
            { stepNumber: 1, instruction: 'Fasten TT motors to mounting slots with M3 30mm screws.', expectedResult: 'Motors are firmly fixed with zero mechanical play.', commonMistake: 'Over-tightening acrylic chassis screws.', safetyNote: 'Keep fingers clear of wheel hubs.' }
          ]
        },
        {
          phaseNumber: 3,
          title: 'Circuit Wiring & Power Distribution',
          objective: 'Wire controller, sensor, and motor driver according to the pin connection schedule.',
          requiredComponents: [platform, 'L298N Driver', 'HC-SR04', 'Jumper Wires'],
          steps: [
            { stepNumber: 1, instruction: 'Connect motor control logic pins (D5-D10) and ultrasonic sensor pins (D11, D12).', expectedResult: 'Color-coded wires seated securely into female headers.', commonMistake: 'Swapping Trig and Echo lines.', safetyNote: 'Always keep battery switch turned OFF during wiring.' }
          ]
        },
        {
          phaseNumber: 4,
          title: 'Firmware Upload & Calibration',
          objective: 'Compile and flash control code to the microcontroller.',
          requiredComponents: ['USB Cable', 'Computer with Arduino IDE'],
          steps: [
            { stepNumber: 1, instruction: 'Open Arduino IDE, select board and port, paste draft code, and click Upload.', expectedResult: 'Done uploading message with 0 compiler errors.', commonMistake: 'Selecting wrong COM port in IDE.', safetyNote: 'Disconnect external battery before connecting USB cable.' }
          ]
        },
        {
          phaseNumber: 5,
          title: 'Sensor & Actuator Quality Assurance Tests',
          objective: 'Validate physical sensor readings and wheel directionality.',
          requiredComponents: ['Assembled kit', 'Flat cardboard obstacle', 'Serial Monitor'],
          steps: [
            { stepNumber: 1, instruction: 'Open Serial Monitor at 9600 baud and move obstacle towards front sensor.', expectedResult: 'Serial monitor outputs decreasing distance in centimeters.', commonMistake: 'Wrong baud rate causing garbage text.', safetyNote: 'Keep hands clear of spinning wheels.' }
          ]
        },
        {
          phaseNumber: 6,
          title: 'Final Autonomous Field Testing',
          objective: 'Place rover on floor and test closed-loop obstacle avoidance navigation.',
          requiredComponents: ['Assembled kit', 'Obstacle course (boxes / books)'],
          steps: [
            { stepNumber: 1, instruction: 'Turn battery ON, place rover on floor 1 meter from wall.', expectedResult: 'Rover drives forward, detects wall at 20cm, stops, steers left, and resumes.', commonMistake: 'Testing on thick shag carpet causing motor stalls.', safetyNote: 'Operate on clean floor away from staircases.' }
          ]
        }
      ]
    },
    testingPlan: {
      checklist: [
        { testName: 'Ultrasonic Pulse Echo Accuracy', targetComponent: 'HC-SR04', procedure: 'Place flat surface at 10cm, 20cm, 30cm; record serial monitor distance.', expectedResult: 'Measured distance matches ruler within +/- 1cm.', isEdgeCase: false },
        { testName: 'Motor Polarity & Directional Consistency', targetComponent: 'TT DC Motors', procedure: 'Send HIGH to IN1/IN3; observe wheel rotation direction.', expectedResult: 'Both left and right wheels rotate forward.', isEdgeCase: false },
        { testName: 'Low Battery Voltage Recovery', targetComponent: 'Battery / Power Rail', procedure: 'Simulate 6.0V discharge condition.', expectedResult: 'MCU resets gracefully or warns without erratic behavior.', isEdgeCase: true },
        { testName: 'Acoustic Sound Absorbing Surface (Fabric)', targetComponent: 'HC-SR04', procedure: 'Present angled foam or fabric obstacle.', expectedResult: 'Sensor recognizes echo timeout and falls back to safe ceiling distance.', isEdgeCase: true }
      ]
    },
    troubleshooting: {
      items: [
        { problem: 'Motors do not spin when powered', possibleCause: 'Missing common ground between Arduino and Motor Driver', whatToCheck: 'Check if jumper wire connects Arduino GND to L298N GND terminal', suggestedFix: 'Connect a jumper wire firmly between Arduino GND and L298N GND terminal block.' },
        { problem: 'Rover turns in continuous circles instead of moving straight', possibleCause: 'One motor is wired in reverse polarity', whatToCheck: 'Check polarity of wires going into OUT1/OUT2 and OUT3/OUT4', suggestedFix: 'Invert the OUT1 and OUT2 motor wires on the driver terminal screw block.' },
        { problem: 'Ultrasonic sensor returns 0cm or 400cm constantly', possibleCause: 'Trig and Echo pins swapped in software or wiring', whatToCheck: 'Verify Trig is on Pin 11 and Echo is on Pin 12', suggestedFix: 'Swap the Trig and Echo wires or update the pin constant values in the firmware.' },
        { problem: 'Microcontroller reboots when motors start turning', possibleCause: 'Motor surge current pulling voltage rail low (voltage sag)', whatToCheck: 'Check if logic 5V is connected to motor battery rather than regulator', suggestedFix: 'Install a 100uF electrolytic capacitor across the 5V and GND power rails, or use separate power for motors.' }
      ]
    },
    safety: {
      electricalRisks: 'Low voltage DC (7.4V - 9V). No mains shock risk. Ensure batteries are not reverse-polarized or short-circuited.',
      heatRisks: 'L298N driver heatsink can become warm during extended heavy load testing (>55°C). Avoid touching heatsink directly.',
      mechanicalRisks: 'TT motor gearbox provides moderate torque. Keep hair and loose clothing away from rotating rubber wheel hubs.',
      waterOrEnvironmentRisks: 'Circuit is not waterproof. Keep away from water sources and conductive metal workbenches.',
      ageAppropriateGuidance: `Suitable for ${selectedClass} under standard teacher/mentor supervision. No soldering required; all connections use insulated DuPont headers.`,
      verificationStatus: 'REVIEW - Age Appropriate Lab Guidance',
    },
    learningCurriculum: learningPlan,
    vivaQuestions: {
      items: [
        { question: 'Why is an H-Bridge driver required instead of powering motors directly from Arduino pins?', answer: 'Microcontroller pins can only safely supply up to 20-40mA of current, whereas DC motors draw 300mA-1500mA. The H-Bridge acts as an electronic power amplifier and allows reversing motor polarity.', concept: 'Inductive Load Driving & H-Bridge Transistors', category: 'Hardware Electronics' },
        { question: 'What is the mathematical formula for ultrasonic Time-of-Flight distance measurement?', answer: 'Distance = (Travel Time * Speed of Sound in Air) / 2. Sound travels at approximately 343 m/s (0.0343 cm/µs). We divide by 2 because the acoustic wave travels to the obstacle and returns as an echo.', concept: 'Acoustic Wave Reflection & Speed of Sound', category: 'Physics & Sensors' },
        { question: 'How does Pulse Width Modulation (PWM) regulate motor rotational speed?', answer: 'PWM switches DC voltage ON and OFF at high frequency. By varying the duty cycle (ratio of ON time to total period), the effective average voltage supplied to the motor is adjusted smoothly without wasting energy as heat in resistors.', concept: 'Pulse Width Modulation (PWM) & RMS Voltage', category: 'Control Systems' },
        { question: 'What is a common ground, and why is it mandatory in microcontroller circuits?', answer: 'A common ground establishes a shared 0V reference potential across all interconnected modules. Without a common ground reference, logic signals cannot be accurately measured as HIGH or LOW between different boards.', concept: 'Ground Reference Potential & Signal Integrity', category: 'Circuit Fundamentals' }
      ]
    },
    submissionRequirements: {
      requirePhotos: true,
      requireVideo: true,
      requireCodeLink: true,
      requireReflection: true,
      instructions: 'Submit a 30-45 second video demo showing your completed project navigating around obstacles, 2 clear photos of your chassis circuit wiring, and a 2-sentence reflection on key engineering lessons learned.',
      evaluationRubric: [
        'Physical Assembly: Structural rigidity and clean cable routing (25%)',
        'Circuit Accuracy: Correct pin connections with common ground reference (25%)',
        'Functional Performance: Flawless obstacle detection and collision avoidance (30%)',
        'Conceptual Reflection: Thoughtful explanation of Time-of-Flight and PWM principles (20%)'
      ]
    },
    marketplaceContent: {
      productTitle: title,
      shortDescription: `Complete hands-on STEM project kit for building ${title} with step-by-step digital lab guidance.`,
      longDescription: `The ${title} is an all-in-one educational hardware kit designed to teach practical electronics, microcontroller interfacing, embedded programming, and hardware debugging. Everything required to assemble and test the project from scratch is included.`,
      keyFeatures: [
        `Hands-on physical build with pre-drilled laser-cut acrylic chassis and ${platform} microcontroller`,
        'High-accuracy ultrasonic distance transducer for real-time spatial sensing',
        'Dual TT gear motors with L298N H-Bridge driver for PWM differential propulsion',
        'Complete 9-module interactive digital curriculum with code, schematics, and viva review',
        'Verified CraftoLearn digital certificate unlocked upon mentor submission review'
      ],
      learningOutcomes: [
        'Construct and wire real-world robotic circuits using industry standard color-coded conventions',
        'Write modular C++ firmware implementing non-blocking sensor acquisition loops',
        'Debug embedded hardware issues using serial telemetry and systematic fault trees'
      ],
      whatsIncluded: requiredComponents.map(c => `${c.quantity}x ${c.name} (${c.purpose})`),
      specifications: [
        { label: 'Microcontroller', value: platform },
        { label: 'Operating Voltage', value: '5V DC Logic / 7.4V Motor Supply' },
        { label: 'Sensing Range', value: '2cm - 400cm Ultrasonic (15° field of view)' },
        { label: 'Target Age', value: selectedClass },
        { label: 'Estimated Assembly Time', value: options?.estimatedBuildTime || '2 - 3 Hours' }
      ],
      faqSuggestions: [
        { question: 'Is soldering required to assemble this kit?', answer: 'No soldering is required. All components use plug-and-play DuPont jumper wires and screw terminals, making it safe and reusable for classrooms and home makers.' },
        { question: 'What software is needed?', answer: 'The kit uses the free, open-source Arduino IDE, compatible with Windows, macOS, Linux, and Chromebooks.' },
        { question: 'Are batteries included?', answer: 'The kit includes the 2x 18650 / 9V battery enclosure with wiring harness. Standard batteries can be inserted directly.' }
      ]
    },

    // Legacy backward-compatibility aliases
    projectOverview: {
      title,
      slug,
      shortDescription: `Complete hands-on STEM project kit for building ${title} with step-by-step digital lab guidance.`,
      description: `The ${title} is an all-in-one educational hardware kit designed to teach practical electronics, microcontroller interfacing, embedded programming, and hardware debugging. Everything required to assemble and test the project from scratch is included.`,
      targetAge: selectedClass,
      recommendedClass: selectedClass,
      difficulty,
      estimatedBuildTime: options?.estimatedBuildTime || '2 - 3 Hours',
      category: options?.category || 'Robotics & Automation',
      tags: [platform.split(' ')[0], 'STEM Kit', 'Sensors', 'DIY Project', 'Robotics'],
      coverImage: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80',
    },
    pricingAndCost: {
      estimatedComponentCost,
      recommendedRetailPrice: suggestedRetailPrice,
      compareAtPrice,
      currency: 'INR',
      marginPercent: estimatedGrossMarginPercent,
    },
    kitContents: requiredComponents.map(c => ({
      name: c.name,
      quantity: c.quantity,
      description: c.purpose,
      isIncluded: true,
      estimatedUnitCost: c.estimatedUnitCost,
      status: c.status
    })),
    specifications: [
      { label: 'Microcontroller', value: platform },
      { label: 'Operating Voltage', value: '5V DC Logic / 7.4V Motor Supply' },
      { label: 'Sensing Range', value: '2cm - 400cm' },
    ],
    safetyNotes: `Low voltage DC (7.4V - 9V). Suitable for ${selectedClass} under standard teacher/mentor supervision. No soldering required.`,
    learningObjectives: [
      'Understand pulse-width modulation (PWM) for motor speed and direction control.',
      'Interface ultrasonic echo-ranging sensors using time-of-flight acoustic calculations.',
      'Construct a robust state-machine firmware architecture for autonomous obstacle avoidance.',
      'Develop real-world hardware troubleshooting, pin diagnostic, and multimeter measurement skills.'
    ],
    learningPlan,
  };
}

let aiClient: GoogleGenAI | null = null;

function safeParseAiJson(text: string): any {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (e) {
    const cleaned = text
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (e2) {
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
      }
      throw e;
    }
  }
}

function getAi(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    try {
      aiClient = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    } catch (err) {
      console.warn('Failed to initialize GoogleGenAI client:', err);
      aiClient = null;
    }
  }
  return aiClient;
}

export interface AppDependencies {
  verifyToken?: TokenVerifier;
  webhookSecret?: string;
  onPaymentCaptured?: (params: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    webhookEventId?: string;
  }) => Promise<{ found: boolean; alreadyProcessed: boolean; orderId: string | null }>;
  onPaymentFailed?: (params: {
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    reason?: string;
    webhookEventId?: string;
  }) => Promise<{ found: boolean; orderId: string | null; ignored?: boolean }>;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.set("trust proxy", 1);

  const requireAuth = createRequireAuth(deps.verifyToken);
  const aiRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: "AI generation rate limit reached. Please wait a minute before trying again.",
  });
  const trackRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: "Too many tracking requests. Please wait a moment and try again.",
  });
  const seenWebhookEvents = new Set<string>();

  // IMPORTANT: Razorpay webhook MUST receive raw body BEFORE express.json().
  app.post(
    "/api/webhooks/razorpay",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      try {
        const signatureHeader = String(req.headers["x-razorpay-signature"] || "");
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));

        const valid = verifyRazorpayWebhookSignature({
          rawBody,
          signatureHeader,
          webhookSecret: deps.webhookSecret,
        });

        if (!valid) {
          return res.status(400).json({ error: "Invalid webhook signature." });
        }

        const eventId = String(req.headers["x-razorpay-event-id"] || "").trim();
        if (eventId && seenWebhookEvents.has(eventId)) {
          return res.status(200).json({ status: "duplicate_ignored", eventId });
        }

        // Persistent webhook idempotency check in Supabase when using live handler
        if (eventId && !deps.onPaymentCaptured && !deps.onPaymentFailed) {
          try {
            const supabase = getSupabaseAdmin();
            if (supabase) {
              const { data: existingEvent } = await supabase
                .from("razorpay_webhook_events")
                .select("id")
                .eq("id", eventId)
                .maybeSingle();
              if (existingEvent) {
                seenWebhookEvents.add(eventId);
                return res.status(200).json({ status: "duplicate_ignored", eventId });
              }
            }
          } catch (evtErr) {
            logDbRouteError("Webhook idempotency read", evtErr);
          }
        }

        let payload: any;
        try {
          payload = JSON.parse(rawBody.toString("utf8"));
        } catch {
          return res.status(400).json({ error: "Invalid JSON webhook payload." });
        }

        const eventType = String(payload?.event || "");
        const paymentEntity = payload?.payload?.payment?.entity || {};
        const razorpayOrderId = String(paymentEntity.order_id || "");
        const razorpayPaymentId = String(paymentEntity.id || "");

        const recordWebhookEvent = async (status: string, orderId?: string | null) => {
          if (!eventId) return;
          seenWebhookEvents.add(eventId);
          if (!deps.onPaymentCaptured && !deps.onPaymentFailed) {
            try {
              const supabase = getSupabaseAdmin();
              if (supabase) {
                await supabase.from("razorpay_webhook_events").upsert({
                  id: eventId,
                  event_type: eventType,
                  razorpay_order_id: razorpayOrderId || null,
                  razorpay_payment_id: razorpayPaymentId || null,
                  result: { orderId: orderId || null, status },
                  processed_at: new Date().toISOString(),
                });
              }
            } catch (evtErr) {
              logDbRouteError("Webhook idempotency write", evtErr);
            }
          }
        };

        if (eventType === "payment.captured" && razorpayOrderId && razorpayPaymentId) {
          const handler =
            deps.onPaymentCaptured ||
            ((p) =>
              finalizePaidOrder({
                razorpayOrderId: p.razorpayOrderId,
                razorpayPaymentId: p.razorpayPaymentId,
                source: "webhook",
                webhookEventId: p.webhookEventId,
              }));
          const result = await handler({
            razorpayOrderId,
            razorpayPaymentId,
            webhookEventId: eventId || undefined,
          });
          await recordWebhookEvent(result.alreadyProcessed ? "already_processed" : "processed", result.orderId);
          return res.status(200).json({
            status: result.alreadyProcessed ? "already_processed" : "processed",
            orderId: result.orderId,
          });
        }

        if (eventType === "payment.failed" && razorpayOrderId) {
          const handler =
            deps.onPaymentFailed ||
            ((p) =>
              markOrderPaymentFailed({
                razorpayOrderId: p.razorpayOrderId,
                razorpayPaymentId: p.razorpayPaymentId,
                reason: p.reason,
                webhookEventId: p.webhookEventId,
              }));
          const result = await handler({
            razorpayOrderId,
            razorpayPaymentId: razorpayPaymentId || undefined,
            reason: paymentEntity.error_description || paymentEntity.error_reason,
            webhookEventId: eventId || undefined,
          });
          await recordWebhookEvent("failed_recorded", result.orderId);
          return res.status(200).json({ status: "failed_recorded", orderId: result.orderId });
        }

        await recordWebhookEvent("ignored", null);
        return res.status(200).json({ status: "ignored", event: eventType });
      } catch (err: any) {
        logDbRouteError("Razorpay webhook error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Webhook processing failed." });
      }
    }
  );

  app.use(express.json({ limit: "10mb" }));

  // --- Supabase PostgreSQL Data Store Gateway (strict per-collection auth & RLS-aligned) ---
  app.use("/api/store", createStoreRouter(deps.verifyToken));

  // --- Server-Side Admin Role Sync (bridges ADMIN_EMAILS allowlist to Supabase users & optional Auth claims) ---
  app.post("/api/auth/sync-role", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const allowedAdmin = isUserAdmin(user);
      if (!allowedAdmin) {
        return res.json({ isAdmin: false, claimsUpdated: false });
      }

      let claimsUpdated = false;
      try {
        const adminAuth = getAdminAuth();
        const userRecord = await adminAuth.getUser(user.uid);
        const existingClaims = userRecord.customClaims || {};
        if (existingClaims.admin !== true || existingClaims.role !== "admin") {
          await adminAuth.setCustomUserClaims(user.uid, {
            ...existingClaims,
            admin: true,
            role: "admin",
          });
          claimsUpdated = true;
        }
      } catch (claimErr: any) {
        logDbRouteError("Admin custom claim sync", claimErr);
      }

      try {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const { data: existing } = await supabase
            .from("users")
            .select("data")
            .eq("id", user.uid)
            .maybeSingle();
          const nowIso = new Date().toISOString();
          const nextData = {
            ...(existing?.data || {}),
            uid: user.uid,
            email: user.email || existing?.data?.email || "",
            name: user.name || existing?.data?.name || user.email?.split("@")[0] || "Admin",
            role: "admin",
            updatedAt: nowIso,
          };
          await supabase.from("users").upsert({
            id: user.uid,
            email: (user.email || "").toLowerCase() || null,
            name: nextData.name,
            role: "admin",
            data: nextData,
          });
        }
      } catch (dbErr: any) {
        logDbRouteError("Admin profile role sync", dbErr);
      }

      return res.json({ isAdmin: true, claimsUpdated });
    } catch (err: any) {
      logDbRouteError("Auth sync-role error", err);
      return res.status(500).json({ error: "Unable to synchronize account role." });
    }
  });

  // --- Server-Authoritative Orders & Razorpay Checkout ---
  app.post("/api/orders/create", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { items, shippingAddress, couponCode, notes } = req.body || {};
      const result = await createServerOrder({
        uid: req.user!.uid,
        userEmail: req.user!.email,
        items,
        shippingAddress,
        couponCode,
        notes,
      });
      return res.status(201).json(result);
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) console.error("Create order error:", err);
      return res.status(status).json({ error: err.message || "Unable to create order." });
    }
  });

  app.post("/api/payments/create-order", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { orderId } = req.body || {};
      if (!orderId || typeof orderId !== "string") {
        return res.status(400).json({ error: "orderId is required." });
      }
      const razorpay = await getOrCreateRazorpayOrder(
        orderId.trim(),
        req.user!.uid,
        isUserAdmin(req.user)
      );
      return res.json({ razorpay });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) console.error("Create Razorpay order error:", err);
      return res.status(status).json({ error: err.message || "Unable to initialize payment." });
    }
  });

  app.post("/api/payments/verify", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
      if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ error: "Missing required Razorpay verification fields." });
      }

      const valid = verifyRazorpayCheckoutSignature({
        razorpayOrderId: String(razorpay_order_id),
        razorpayPaymentId: String(razorpay_payment_id),
        razorpaySignature: String(razorpay_signature),
      });

      if (!valid) {
        return res.status(400).json({ error: "Payment signature verification failed." });
      }

      // Confirm order belongs to requesting user (or admin)
      const supabase = requireSupabaseAdmin();
      const { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .select("id, user_id")
        .eq("id", String(orderId).trim())
        .maybeSingle();
      if (orderErr) throw orderErr;
      if (!orderRow) {
        return res.status(404).json({ error: "Order not found." });
      }
      if (orderRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }

      const result = await finalizePaidOrder({
        orderId: orderRow.id,
        razorpayOrderId: String(razorpay_order_id),
        razorpayPaymentId: String(razorpay_payment_id),
        source: "verify",
      });

      return res.json({
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        orderId: result.orderId,
      });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) console.error("Verify payment error:", err);
      return res.status(status).json({ error: err.message || "Payment verification failed." });
    }
  });

  // Safe Public Order Tracking (requires orderId + matching email OR phone; returns zero PII)
  app.post("/api/orders/track", trackRateLimit, async (req, res) => {
    try {
      const { orderId, email, phone } = req.body || {};
      const cleanOrderId = String(orderId || "").trim().toUpperCase();
      if (!cleanOrderId) {
        return res.status(400).json({ error: "Order ID is required." });
      }
      if (!email && !phone) {
        return res
          .status(400)
          .json({ error: "Please provide the email address or phone number used for the order." });
      }

      const supabase = requireSupabaseAdmin();
      let { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .select("*")
        .eq("id", cleanOrderId)
        .maybeSingle();
      if (orderErr) throw orderErr;
      if (!orderRow) {
        const alt = await supabase
          .from("orders")
          .select("*")
          .eq("order_number", cleanOrderId)
          .maybeSingle();
        if (alt.error) throw alt.error;
        orderRow = alt.data;
      }

      if (!orderRow) {
        return res.status(404).json({ error: "No matching order found with those details." });
      }

      const data = orderRow.data && typeof orderRow.data === "object" ? orderRow.data : {};
      if (!verifyTrackingOwnership(data, email, phone)) {
        return res.status(404).json({ error: "No matching order found with those details." });
      }

      return res.json({ tracking: formatPublicTrackingResponse(orderRow.id, data) });
    } catch (err: any) {
      logDbRouteError("Track order error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        error:
          status === 503
            ? "Order tracking database is not configured yet."
            : "Unable to look up order status right now.",
      });
    }
  });

  // --- Server-Side Certificate Issuance, Revocation & Public Verification ---
  app.post(
    "/api/admin/certificates/issue",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const certificate = await issueCertificateServer({
          issuedByUid: req.user!.uid,
          studentId: req.body?.studentId,
          studentName: req.body?.studentName,
          studentEmail: req.body?.studentEmail,
          projectId: req.body?.projectId,
          projectTitle: req.body?.projectTitle,
          category: req.body?.category,
          instructorName: req.body?.instructorName,
          organizationName: req.body?.organizationName,
          submissionId: req.body?.submissionId,
        });
        return res.status(201).json({ certificate });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) console.error("Issue certificate error:", err);
        return res.status(status).json({ error: err.message || "Unable to issue certificate." });
      }
    }
  );

  app.post(
    "/api/admin/certificates/revoke",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const certificate = await revokeCertificateServer({
          certificateId: req.body?.certificateId,
          revokedByUid: req.user!.uid,
          reason: req.body?.reason,
        });
        return res.json({ certificate });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) console.error("Revoke certificate error:", err);
        return res.status(status).json({ error: err.message || "Unable to revoke certificate." });
      }
    }
  );

  app.get("/api/certificates/verify/:certId", trackRateLimit, async (req, res) => {
    try {
      const cert = await verifyCertificateServer(String(req.params.certId || ""));
      if (!cert) {
        return res.status(404).json({ error: "Certificate not found." });
      }
      return res.json({ certificate: cert });
    } catch (err: any) {
      logDbRouteError("Verify certificate error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        error:
          status === 503
            ? "Credential registry database is not configured yet."
            : "Unable to verify certificate right now.",
      });
    }
  });

  // Protect ALL /api/admin/* routes with requireAuth + requireAdmin + rate limiting
  app.use("/api/admin", requireAuth, requireAdmin, aiRateLimit);

  // Advanced AI Project Kit & Curriculum Proposal Assistant (V2)
  app.post("/api/admin/ai-generate-project-proposal", async (req, res) => {
    try {
      const {
        prompt,
        targetAge,
        selectedClass,
        difficulty,
        platform,
        sensorRequirements,
        actuatorRequirements,
        estimatedBuildTime,
        budget,
        category,
        constraints,
        safetyRequirements,
        additionalInstructions,
        inventoryComponents,
      } = req.body;

      if (!prompt) {
        return res.status(400).json({ error: "Project idea prompt is required." });
      }

      const options = {
        platform: platform || 'Arduino Uno / Nano (ATmega328P)',
        selectedClass: selectedClass || targetAge || 'Class 8 - 10 (Age 13+)',
        difficulty: difficulty || 'Intermediate',
        estimatedBuildTime: estimatedBuildTime || '2 - 3 Hours',
        category: category || 'Robotics & Automation',
      };

      const ai = getAi();
      if (!ai) {
        console.info("GEMINI_API_KEY not configured or client unavailable. Using structured proposal generator fallback.");
        const fallback = fallbackStructuredProjectProposal(prompt, options);
        return res.json(fallback);
      }

      try {
        const generationPrompt = `You are the Lead Hardware Engineer, STEM Curriculum Architect, and Product Director at CraftoLearn (a hands-on physical STEM kit manufacturer and learning platform).

A prompt for a new physical STEM project kit is provided by an Administrator:
PROMPT: "${prompt}"

SPECIFICATIONS & PARAMETERS:
- Target Group: ${options.selectedClass}
- Difficulty Level: ${options.difficulty}
- Hardware Platform / MCU: ${options.platform}
- Sensor Requirements: ${sensorRequirements || 'Auto-select best fit for the project concept'}
- Actuator / Output Requirements: ${actuatorRequirements || 'Auto-select best fit for the project concept'}
- Estimated Build Duration: ${options.estimatedBuildTime}
- Target Budget: ${budget ? `₹${budget}` : 'Reasonable kit budget (INR)'}
- Category: ${options.category}
- Constraints: ${constraints || 'None specified'}
- Safety Requirements: ${safetyRequirements || 'Age appropriate for target students'}
- Additional Instructions: ${additionalInstructions || 'None'}
- Current Known Inventory: ${JSON.stringify(inventoryComponents || [])}

Generate a comprehensive, production-grade physical STEM project kit proposal and complete 9-module learning curriculum.

Return pure JSON matching this exact structure:
{
  "projectInformation": {
    "title": "string (Compelling, professional STEM Kit Title)",
    "slug": "string (kebab-case)",
    "tagline": "string (1 punchy store tagline)",
    "shortDescription": "string (1-2 sentences for store listing)",
    "description": "string (comprehensive overview of what the kit builds and what students learn)",
    "problemStatement": "string (the real-world problem or hands-on engineering challenge this kit addresses)",
    "projectObjective": "string (clear engineering objective)",
    "targetAge": "string (e.g. Class 8 - 10 / Age 13+)",
    "recommendedClass": "string",
    "difficulty": "Beginner | Intermediate | Advanced",
    "estimatedBuildTime": "string (e.g. 2 - 3 Hours)",
    "category": "Robotics & Automation | IoT & Smart Systems | Green Energy & Physics | AI & Electronics | Wearables",
    "tags": ["string"],
    "skillsLearned": ["string (4 key hands-on skills)"],
    "coverImage": "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80"
  },
  "technicalOverview": {
    "howItWorks": "string (clear physics and electronics explanation)",
    "systemArchitecture": {
      "input": "string (sensors / power telemetry)",
      "processing": "string (microcontroller clock, logic loops)",
      "output": "string (actuators, display, sound)",
      "controlLogic": "string (state machine or loop explanation)"
    },
    "hardwareSoftwareRelationship": "string (how code controls registers and reads physical transducer voltages)"
  },
  "hardwareArchitecture": {
    "microcontroller": "string",
    "sensors": ["string"],
    "actuators": ["string"],
    "powerRequirements": "string (e.g. 7.4V Li-ion or 9V DC battery pack)",
    "operatingVoltage": "string (e.g. 5V DC Logic)",
    "electricalConsiderations": "string (inductive noise, common ground, decoupling)"
  },
  "billOfMaterials": {
    "requiredComponents": [
      {
        "name": "string (Item name)",
        "quantity": 1,
        "purpose": "string (specification / function in the build)",
        "isRequired": true,
        "estimatedUnitCost": 150,
        "status": "in_inventory | new_component"
      }
    ],
    "optionalComponents": [
      {
        "name": "string",
        "quantity": 1,
        "purpose": "string",
        "isRequired": false,
        "estimatedUnitCost": 100,
        "status": "in_inventory | new_component"
      }
    ]
  },
  "costEstimation": {
    "estimatedComponentCost": 1200,
    "estimatedPackagingCost": 150,
    "estimatedMiscCost": 80,
    "estimatedKitCost": 1430,
    "suggestedRetailPrice": 2299,
    "compareAtPrice": 2799,
    "estimatedGrossMarginPercent": 48,
    "costDisclaimer": "AI-estimated financial breakdown for development planning. Supplier quotes and actual BOM costs must be reviewed by Admin."
  },
  "circuitPlan": {
    "pinConnections": [
      {
        "fromComponent": "string",
        "fromPin": "string",
        "toComponent": "string",
        "toPin": "string",
        "purpose": "string",
        "notes": "string"
      }
    ],
    "powerConsiderations": "string",
    "electricalSafetyNotes": "string",
    "verificationStatus": "VERIFY - AI Generated Circuit Suggestion"
  },
  "softwarePlan": {
    "programmingPlatform": "string (e.g. Arduino C++ (Arduino IDE))",
    "requiredLibraries": ["string"],
    "logicOverview": "string",
    "pseudocode": "string",
    "draftCode": "string (complete, syntactically valid Arduino/C++ code with setup, loop, pin constants, comments)",
    "testingApproach": "string",
    "verificationStatus": "TEST REQUIRED - AI Generated Draft Code"
  },
  "buildPlan": {
    "phases": [
      {
        "phaseNumber": 1,
        "title": "string",
        "objective": "string",
        "requiredComponents": ["string"],
        "steps": [
          {
            "stepNumber": 1,
            "instruction": "string",
            "expectedResult": "string",
            "commonMistake": "string",
            "safetyNote": "string"
          }
        ]
      }
    ]
  },
  "testingPlan": {
    "checklist": [
      {
        "testName": "string",
        "targetComponent": "string",
        "procedure": "string",
        "expectedResult": "string",
        "isEdgeCase": false
      }
    ]
  },
  "troubleshooting": {
    "items": [
      {
        "problem": "string",
        "possibleCause": "string",
        "whatToCheck": "string",
        "suggestedFix": "string"
      }
    ]
  },
  "safety": {
    "electricalRisks": "string",
    "heatRisks": "string",
    "mechanicalRisks": "string",
    "waterOrEnvironmentRisks": "string",
    "ageAppropriateGuidance": "string",
    "verificationStatus": "REVIEW - Age Appropriate Lab Guidance"
  },
  "learningCurriculum": [
    {
      "order": 1,
      "id": "string",
      "title": "string",
      "type": "intro | components | assembly | wiring | programming | testing | troubleshooting | viva | submission",
      "published": true,
      "estimatedTime": "string",
      "content": "string",
      "steps": [{ "title": "string", "instruction": "string", "tips": "string" }],
      "pinConnections": [{ "fromComponent": "string", "fromPin": "string", "toComponent": "string", "toPin": "string", "notes": "string" }],
      "codeLanguage": "cpp",
      "code": "string",
      "troubleshootingItems": [{ "problem": "string", "possibleCause": "string", "solution": "string" }],
      "vivaQuestions": [{ "question": "string", "answer": "string", "concept": "string" }],
      "submissionRequirements": {
        "requirePhotos": true,
        "requireVideo": true,
        "requireCodeLink": true,
        "requireReflection": true,
        "instructions": "string"
      }
    }
  ],
  "vivaQuestions": {
    "items": [
      {
        "question": "string",
        "answer": "string",
        "concept": "string",
        "category": "string"
      }
    ]
  },
  "submissionRequirements": {
    "requirePhotos": true,
    "requireVideo": true,
    "requireCodeLink": true,
    "requireReflection": true,
    "instructions": "string",
    "evaluationRubric": ["string"]
  },
  "marketplaceContent": {
    "productTitle": "string",
    "shortDescription": "string",
    "longDescription": "string",
    "keyFeatures": ["string"],
    "learningOutcomes": ["string"],
    "whatsIncluded": ["string"],
    "specifications": [{ "label": "string", "value": "string" }],
    "faqSuggestions": [{ "question": "string", "answer": "string" }]
  }
}`;

        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: generationPrompt,
          config: {
            responseMimeType: "application/json",
            systemInstruction: "You are the Lead STEM Hardware Architect at CraftoLearn. Produce meticulously formatted, accurate, real-world hardware kit specifications, valid Arduino code, and structured lab curricula.",
          }
        });

        const jsonText = response.text || "{}";
        const parsedData = safeParseAiJson(jsonText);

        // Ensure legacy compatibility fields are attached
        parsedData.projectOverview = parsedData.projectOverview || parsedData.projectInformation || {};
        parsedData.pricingAndCost = parsedData.pricingAndCost || parsedData.costEstimation || {};
        parsedData.kitContents = parsedData.kitContents || parsedData.billOfMaterials?.requiredComponents || [];
        parsedData.learningPlan = parsedData.learningPlan || parsedData.learningCurriculum || [];

        return res.json(parsedData);
      } catch (geminiErr: any) {
        console.warn("Gemini generation notice, falling back to smart structure generator:", geminiErr?.message);
        const fallback = fallbackStructuredProjectProposal(prompt, options);
        return res.json(fallback);
      }
    } catch (err: any) {
      console.error("AI Project Gen Error:", err);
      res.status(500).json({ error: err.message || "Failed to generate project proposal" });
    }
  });

  // Dedicated Section Regeneration Endpoint
  app.post("/api/admin/ai-regenerate-section", async (req, res) => {
    try {
      const { section, projectContext, customInstruction } = req.body;
      if (!section || !projectContext) {
        return res.status(400).json({ error: "Section and project context are required." });
      }

      const ai = getAi();
      if (!ai) {
        const fallback = fallbackStructuredProjectProposal(projectContext.title || 'STEM Kit');
        if (section === 'bom') return res.json({ billOfMaterials: fallback.billOfMaterials });
        if (section === 'circuit') return res.json({ circuitPlan: fallback.circuitPlan });
        if (section === 'code') return res.json({ softwarePlan: fallback.softwarePlan });
        if (section === 'troubleshooting') return res.json({ troubleshooting: fallback.troubleshooting });
        if (section === 'curriculum') return res.json({ learningCurriculum: fallback.learningCurriculum });
        if (section === 'viva') return res.json({ vivaQuestions: fallback.vivaQuestions });
        if (section === 'marketplace') return res.json({ marketplaceContent: fallback.marketplaceContent });
        if (section === 'buildPlan') return res.json({ buildPlan: fallback.buildPlan });
        if (section === 'testing') return res.json({ testingPlan: fallback.testingPlan });
        if (section === 'safety') return res.json({ safety: fallback.safety });
        return res.json({});
      }

      const promptText = `You are the Lead Hardware Engineer at CraftoLearn.
Regenerate ONLY the "${section}" section for the following STEM project kit:

PROJECT TITLE: "${projectContext.title || 'STEM Project Kit'}"
TARGET: ${projectContext.targetAge || 'Class 8-10'}
DIFFICULTY: ${projectContext.difficulty || 'Intermediate'}
MICROCONTROLLER: ${projectContext.microcontroller || 'Arduino Uno / Nano'}
DESCRIPTION: ${projectContext.description || ''}
CUSTOM ADMIN INSTRUCTION: "${customInstruction || 'Make it exceptionally structured, clear, and safe.'}"

Return pure JSON containing ONLY the regenerated section corresponding to "${section}".
Format options:
- If section == "bom": { "billOfMaterials": { "requiredComponents": [...], "optionalComponents": [...] } }
- If section == "circuit": { "circuitPlan": { "pinConnections": [...], "powerConsiderations": "...", "electricalSafetyNotes": "...", "verificationStatus": "VERIFY - AI Generated Circuit Suggestion" } }
- If section == "code": { "softwarePlan": { "programmingPlatform": "...", "requiredLibraries": [...], "logicOverview": "...", "pseudocode": "...", "draftCode": "...", "testingApproach": "...", "verificationStatus": "TEST REQUIRED - AI Generated Draft Code" } }
- If section == "troubleshooting": { "troubleshooting": { "items": [{ "problem": "...", "possibleCause": "...", "whatToCheck": "...", "suggestedFix": "..." }] } }
- If section == "curriculum": { "learningCurriculum": [...] (9 modules) }
- If section == "viva": { "vivaQuestions": { "items": [{ "question": "...", "answer": "...", "concept": "...", "category": "..." }] } }
- If section == "marketplace": { "marketplaceContent": { "productTitle": "...", "shortDescription": "...", "longDescription": "...", "keyFeatures": [...], "learningOutcomes": [...], "whatsIncluded": [...], "specifications": [...], "faqSuggestions": [...] } }
- If section == "buildPlan": { "buildPlan": { "phases": [...] } }
- If section == "testing": { "testingPlan": { "checklist": [...] } }
- If section == "safety": { "safety": { "electricalRisks": "...", "heatRisks": "...", "mechanicalRisks": "...", "waterOrEnvironmentRisks": "...", "ageAppropriateGuidance": "...", "verificationStatus": "REVIEW - Age Appropriate Lab Guidance" } }`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: promptText,
        config: {
          responseMimeType: "application/json",
          systemInstruction: "You are the Lead STEM Architect at CraftoLearn. Return high-quality, practical, verified engineering JSON data.",
        }
      });

      const jsonText = response.text || "{}";
      const parsedData = safeParseAiJson(jsonText);
      return res.json(parsedData);
    } catch (err: any) {
      console.error("AI Regenerate Section Error:", err);
      res.status(500).json({ error: err.message || "Failed to regenerate section" });
    }
  });

  // Dedicated AI Shop Product / Component Generator
  app.post("/api/admin/ai-generate-product", async (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: "Product prompt is required." });
      }

      const ai = getAi();
      if (!ai) {
        return res.json({
          name: prompt.trim(),
          slug: prompt.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
          shortDescription: `High-precision ${prompt} engineered for hands-on STEM education and DIY robotics prototyping.`,
          description: `### Product Overview\nThe **${prompt}** is a reliable hardware module built for students, hobbyists, and makers constructing embedded systems.\n\n### Key Highlights\n- Standard 2.54mm breadboard-friendly pin breakout\n- Wide operating voltage tolerance (3.3V / 5.0V logic compatible)\n- Low power consumption with onboard signal conditioning circuitry\n\n### Hardware Pinout\n- **VCC**: 3.3V - 5V DC power supply\n- **GND**: Common system ground reference\n- **SIG / OUT**: Telemetry signal pin`,
          price: 299,
          compareAtPrice: 449,
          difficulty: 'Beginner',
          recommendedClass: 'Class 6 - 12',
          estimatedBuildTime: '30 mins',
          thumbnail: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80',
          includedItems: [`1x ${prompt}`, '1x 4-pin Female-to-Female DuPont Wire Harness', '1x Quick Pinout Reference Sheet'],
          learningOutcomes: [
            'Understand sensor interfacing and voltage safety guidelines',
            'Connect sensor to Arduino/ESP32 without short circuits',
            'Read and calibrate telemetry data in software'
          ]
        });
      }

      const generationPrompt = `You are the Lead Hardware Engineer and STEM Catalog Architect at CraftoLearn.
Generate complete, rich product information for an electronics/STEM shop product or hardware component.

USER PROMPT: "${prompt}"

Return pure JSON matching this exact structure:
{
  "name": "string (clear, professional product name, e.g. 'HC-SR04 Ultrasonic Distance Sensor Module')",
  "slug": "string (lowercase url slug)",
  "shortDescription": "string (1-2 punchy sentences summarizing function & compatibility)",
  "description": "string (rich markdown with ### Overview, ### Key Features, ### Pinout & Wiring, and ### Usage Tips)",
  "price": number (realistic retail price in Indian Rupees INR, e.g. 199, 499, 899),
  "compareAtPrice": number (higher strike-through price in INR, e.g. 299, 699, 1199),
  "difficulty": "Beginner" | "Intermediate" | "Advanced",
  "recommendedClass": "string (e.g. 'Class 6 - 8' or 'Class 8 - 10' or 'Class 9 - 12')",
  "estimatedBuildTime": "string (e.g. '30 mins' or '1 Hour')",
  "thumbnail": "string (Unsplash electronics photo url)",
  "includedItems": ["string (e.g. '1x Sensor Module', '4x DuPont Jumper Wires')"],
  "learningOutcomes": ["string (2-4 practical learning outcomes for students)"]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: generationPrompt,
        config: {
          responseMimeType: "application/json",
          systemInstruction: "You are the Lead STEM Architect at CraftoLearn. Output accurate, structured hardware product JSON.",
        }
      });

      const jsonText = response.text || "{}";
      const parsedData = safeParseAiJson(jsonText);
      return res.json(parsedData);
    } catch (err: any) {
      console.error("AI Product Gen Error:", err);
      const prompt = req.body?.prompt || 'STEM Component';
      return res.json({
        name: prompt.trim(),
        slug: prompt.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
        shortDescription: `High-precision ${prompt} engineered for hands-on STEM education and DIY robotics prototyping.`,
        description: `### Product Overview\nThe **${prompt}** is a reliable hardware module built for students, hobbyists, and makers constructing embedded systems.`,
        price: 299,
        compareAtPrice: 449,
        difficulty: 'Beginner',
        recommendedClass: 'Class 6 - 12',
        estimatedBuildTime: '30 mins',
        thumbnail: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80',
        includedItems: [`1x ${prompt}`, '1x Pinout Reference Sheet', '4x DuPont Jumper Wires'],
        learningOutcomes: [
          'Understand pinout connections and voltage tolerances',
          'Interface safely with Arduino, ESP32, and Raspberry Pi'
        ]
      });
    }
  });

  // Dedicated AI Project Kit Generator (for AdminProjectKitModal)
  app.post("/api/admin/ai-generate-project-kit", async (req, res) => {
    try {
      const { prompt, difficulty, targetAge, category } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: "Project kit prompt is required." });
      }

      const ai = getAi();
      if (!ai) {
        const fallback = fallbackStructuredProjectProposal(prompt, { difficulty, targetAge, category });
        return res.json({
          title: fallback.projectOverview.title,
          slug: fallback.projectOverview.slug || prompt.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
          shortDescription: fallback.projectOverview.shortDescription,
          description: fallback.projectOverview.description,
          difficulty: fallback.projectOverview.difficulty || difficulty || 'Beginner',
          targetAge: fallback.projectOverview.targetAge || targetAge || 'Class 8 - 10',
          category: fallback.projectOverview.category || category || 'Robotics & Automation',
          estimatedBuildTime: fallback.projectOverview.estimatedBuildTime || '2 Hours',
          price: fallback.pricingAndCost?.recommendedRetailPrice || 1999,
          compareAtPrice: fallback.pricingAndCost?.compareAtPrice || 2499,
          sku: `KIT-${Math.floor(1000 + Math.random() * 9000)}`,
          stock: 15,
          coverImage: fallback.projectOverview.coverImage || 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80',
          kitContents: (fallback.kitContents || []).map((c: any) => ({
            name: c.name,
            quantity: c.quantity || 1,
            description: c.description || c.specs || '',
            isIncluded: true,
            category: c.category || 'Component'
          })),
          specifications: fallback.specifications || [
            { label: 'Microcontroller', value: 'Arduino Uno / ATmega328P' },
            { label: 'Operating Voltage', value: '5V DC via 9V / 18650 Battery' },
            { label: 'Programming Platform', value: 'Arduino C++ / Block-based IDE' },
            { label: 'Skill Level', value: difficulty || 'Beginner' }
          ],
          learningObjectives: fallback.learningObjectives || [
            'Master sensor telemetry acquisition and signal conditioning',
            'Construct mechanical chassis and wire motor drivers safely',
            'Write non-blocking firmware loops in Arduino C++'
          ],
          safetyNotes: fallback.safety?.electricalRisks || 'Always disconnect battery power before modifying circuit wiring. Do not reverse polarity on motor driver terminals.'
        });
      }

      const generationPrompt = `You are the Chief Hardware Architect at CraftoLearn.
Generate a comprehensive, production-ready STEM Project Kit specification.

PROJECT TITLE / IDEA: "${prompt}"
DIFFICULTY: ${difficulty || 'Beginner'}
TARGET GRADE/AGE: ${targetAge || 'Class 8 - 10'}
CATEGORY: ${category || 'Robotics & Automation'}

Return pure JSON matching this exact schema:
{
  "title": "string (compelling, educational STEM kit name)",
  "slug": "string (clean url slug)",
  "shortDescription": "string (1-2 sentences summarizing what students build and learn)",
  "description": "string (rich markdown format including ### Kit Summary, ### Key Concepts, ### Hands-On Lab Highlights)",
  "difficulty": "Beginner" | "Intermediate" | "Advanced",
  "targetAge": "string (e.g. 'Class 6 - 8 (Age 11+)' or 'Class 8 - 10 (Age 13+)' or 'Class 11 - 12 (Age 16+')",
  "category": "string (e.g. 'Robotics & Automation', 'IoT & Smart Home', 'Renewable Energy', 'Sensor Diagnostics')",
  "estimatedBuildTime": "string (e.g. '2 - 3 Hours')",
  "price": number (realistic kit price in Indian Rupees INR, e.g. 1499, 1999, 2499),
  "compareAtPrice": number (MSRP price in INR, e.g. 1999, 2499, 2999),
  "sku": "string (e.g. 'KIT-BOT-101')",
  "stock": number (e.g. 20),
  "coverImage": "string (unsplash robotics/electronics url)",
  "kitContents": [
    {
      "name": "string (e.g. 'Arduino Uno R3 Compatible Board')",
      "quantity": number,
      "description": "string (e.g. 'Microcontroller with ATmega328P and USB Cable')",
      "isIncluded": true,
      "category": "Microcontroller" | "Sensors" | "Actuators" | "Power & Wires" | "Chassis & Hardware"
    }
  ],
  "specifications": [
    { "label": "Microcontroller", "value": "string" },
    { "label": "Operating Voltage", "value": "string" },
    { "label": "Communication", "value": "string" },
    { "label": "Motor Driver", "value": "string" },
    { "label": "Power Source", "value": "string" }
  ],
  "learningObjectives": [
    "string (3-5 clear bullet points of practical engineering skills gained)"
  ],
  "safetyNotes": "string (essential safety guidelines: voltage limits, battery polarity, motor drive isolation)"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: generationPrompt,
        config: {
          responseMimeType: "application/json",
          systemInstruction: "You are the Lead STEM Architect at CraftoLearn. Output accurate, structured hardware project kit JSON.",
        }
      });

      const jsonText = response.text || "{}";
      const parsedData = safeParseAiJson(jsonText);
      return res.json(parsedData);
    } catch (err: any) {
      console.error("AI Project Kit Gen Error:", err);
      const prompt = req.body?.prompt || 'STEM Project Kit';
      const fallback = fallbackStructuredProjectProposal(prompt);
      return res.json({
        title: fallback.projectOverview.title,
        slug: prompt.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
        shortDescription: fallback.projectOverview.shortDescription,
        description: fallback.projectOverview.description,
        difficulty: fallback.projectOverview.difficulty || 'Beginner',
        targetAge: fallback.projectOverview.targetAge || 'Class 8 - 10',
        category: fallback.projectOverview.category || 'Robotics & Automation',
        estimatedBuildTime: fallback.projectOverview.estimatedBuildTime || '2 Hours',
        price: 1999,
        compareAtPrice: 2499,
        sku: `KIT-${Math.floor(1000 + Math.random() * 9000)}`,
        stock: 15,
        coverImage: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80',
        kitContents: (fallback.kitContents || []).map((c: any) => ({
          name: c.name,
          quantity: c.quantity || 1,
          description: c.description || '',
          isIncluded: true,
          category: 'Component'
        })),
        specifications: [
          { label: 'Microcontroller', value: 'Arduino Uno / ATmega328P' },
          { label: 'Operating Voltage', value: '5V DC' },
          { label: 'Programming Platform', value: 'Arduino IDE C++' }
        ],
        learningObjectives: fallback.learningObjectives || [
          'Master sensor interfacing',
          'Learn circuit diagnostics and motor control'
        ],
        safetyNotes: 'Always disconnect battery before changing wires.'
      });
    }
  });

  // Legacy fallback support for older endpoints
  app.post("/api/admin/ai-generate-project", async (req, res) => {
    const fallback = fallbackStructuredProjectProposal(req.body.prompt || 'STEM Kit');
    return res.json({
      title: fallback.projectOverview.title,
      description: fallback.projectOverview.description,
      difficulty: fallback.projectOverview.difficulty,
      estimatedTime: fallback.projectOverview.estimatedBuildTime,
      recommendedAge: fallback.projectOverview.targetAge,
      components: fallback.kitContents.map((c: any) => c.name),
      learningObjectives: fallback.learningObjectives,
      thumbnail: fallback.projectOverview.coverImage,
      modules: {
        introduction: { title: 'Project Overview', content: fallback.projectOverview.description },
      }
    });
  });

  app.get("/sitemap.xml", (req, res) => {
    const baseUrl = (process.env.SITE_URL || process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
    const currentDate = new Date().toISOString().split('T')[0];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/shop</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/projects</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${baseUrl}/track-order</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>${baseUrl}/verify-certificate</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/about</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
</urlset>`;
    res.header('Content-Type', 'application/xml');
    res.send(xml);
  });

  app.get("/robots.txt", (req, res) => {
    const baseUrl = (process.env.SITE_URL || process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
    const robots = `User-agent: *
Allow: /
Sitemap: ${baseUrl}/sitemap.xml

# CraftoLearn Official SEO Robots Directives
`;
    res.header('Content-Type', 'text/plain');
    res.send(robots);
  });

  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      database: "supabase",
      databaseConfigured: isSupabaseConfigured(),
      keyMode: getSupabaseKeyMode(),
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get(/.*/, (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (process.env.NODE_ENV !== "test" && !process.env.SKIP_SERVER_AUTOSTART) {
  startServer();
}
