import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import {
  buildDynamicLlmsTxt,
  buildGoogleMerchantXml,
  buildRobotsTxt,
  buildRootFallbackHtml,
  buildServerCategoryStructuredData,
  buildServerGuideStructuredData,
  buildServerProductStructuredData,
  buildSitemapXml,
  buildStaticPageStructuredData,
  CANONICAL_SITE_URL,
  getAllSeoCategoryLinks,
  injectRouteMetaIntoHtml,
  loadDistIndexHtmlTemplate,
  SeoCatalogProduct,
  SeoCatalogProject,
  SitemapRecord,
  STATIC_PAGE_META_MAP,
} from "./server/lib/seoHtml.js";
import {
  getSeoCategoryBySlug,
  KIT_SEO_CATEGORIES,
  matchesSeoCategory,
  PART_SEO_CATEGORIES,
} from "./src/config/seoCategories.js";
import {
  getCanonicalSiteUrl,
  isNoIndexPath,
  isNonCanonicalStagingHost,
} from "./server/lib/siteUrl.js";
import {
  AuthenticatedRequest,
  createRateLimiter,
  createRequireAuth,
  isUserAdmin,
  requireAdmin,
  TokenVerifier,
} from "./server/lib/authMiddleware.js";
import {
  createServerOrder,
  formatPublicTrackingResponse,
  verifyTrackingOwnership,
} from "./server/lib/orders.js";
import {
  CouponLookupFn,
  lookupCouponRuleByCode,
  validateCouponForSubtotal,
} from "./server/lib/coupons.js";
import {
  issueCertificateServer,
  revokeCertificateServer,
  verifyCertificateServer,
} from "./server/lib/certificates.js";
import {
  getSupabaseAdmin,
  getSupabaseHealthInfo,
  getSupabaseKeyMode,
  isSupabaseConfigured,
  isSupabaseMissingTableError,
  isSupabasePermissionError,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from "./server/lib/supabaseAdmin.js";
import { createStoreRouter } from "./server/lib/storeRouter.js";
import { createMobileRouter, MobileCatalogFetcher } from "./server/lib/mobileRouter.js";
import { createAdminAgentRouter } from "./server/lib/adminAgentRouter.js";
import {
  AddressStore,
  createUserAddress,
  deleteUserAddress,
  listUserAddresses,
  setDefaultUserAddress,
  updateUserAddress,
} from "./server/lib/addresses.js";
import {
  GeoFetcher,
  parseCoordinates,
  reverseGeocode,
  searchPlaces,
} from "./server/lib/geo.js";
import {
  buildSignedMockWebhook,
  getPaymentAdapter,
  getPaymentProviderName,
  PaymentAdapter,
  PaymentProviderName,
} from "./server/payments/index.js";
import { isValidUuid, processPaymentWebhook } from "./server/payments/webhookProcessor.js";
import {
  formatPaiseInr,
  getMerchantUpiVpa,
  getUpiHealthInfo,
  isValidUpiVpa,
  isValidUtr,
  parseUpiBridgePayload,
  ParsedUpiBridgePayload,
  signUpiBridgeWebhook,
  verifyUpiBridgeWebhook,
} from "./server/payments/upiBridge.js";
import {
  createNotification,
  normalizeNotificationRow,
  notifyAdmins,
  notifyOrderPaymentConfirmed,
  NotificationType,
} from "./server/lib/notifications.js";
import {
  resolvePushChannelId,
  sendPushToTokens,
  sendPushToUser,
} from "./server/lib/push.js";
import {
  deleteCatalogMediaObject,
  MAX_CATALOG_UPLOAD_BYTES,
  uploadCatalogMediaBuffer,
} from "./server/lib/storage.js";
import {
  isUuidString,
  listAdminCatalogKits,
  syncAllKitsToProjects,
  syncProductKitToProject,
} from "./server/lib/catalogSync.js";
import {
  cleanupExpiredSubmissionPhotos,
  getStudentLearnPayload,
  listAdminSubmissions,
  reviewSubmission,
  submitBuildPhoto,
} from "./server/lib/submissions.js";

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
  paymentAdapter?: PaymentAdapter;
  onUnifiedFinalizePaidOrder?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    gatewayPaymentId: string;
    utrNumber?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
  onUnifiedMarkPaymentFailed?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    reason?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
  upiBridgeSecret?: string;
  onVerifyUpiWebhook?: (payload: ParsedUpiBridgePayload) => Promise<Record<string, unknown>>;
  lookupCouponByCode?: CouponLookupFn;
  addressStore?: AddressStore;
  geoFetcher?: GeoFetcher;
  mobileCatalogFetcher?: MobileCatalogFetcher;
  seoCatalogFetcher?: () => Promise<{
    products: SeoCatalogProduct[];
    projects: SeoCatalogProject[];
  }>;
  adminCatalogSupabase?: any;
  adminAgentSupabase?: any;
  submissionsSupabase?: any;
  notifyAdminsFn?: (payload: any) => Promise<any>;
  notifyStudentFn?: (userId: string, payload: any) => Promise<any>;
  aiFetchImpl?: typeof fetch;
  adminAgentActionSecret?: string;
  enableHtmlMetaRoutes?: boolean;
  htmlTemplate?: string;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.set("trust proxy", 1);

  // Prevent duplicate indexing of *.vercel.app / non-production staging hosts & private routes
  app.use((req, res, next) => {
    const forwardedOrHost = req.headers["x-forwarded-host"] || req.headers.host;
    if (isNonCanonicalStagingHost(forwardedOrHost) || isNoIndexPath(req.path)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });

  // 301 strip trailing slashes (except root "/" and "/api/*")
  app.use((req, res, next) => {
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      req.path.length > 1 &&
      req.path.endsWith("/") &&
      !req.path.startsWith("/api/")
    ) {
      const stripped = req.path.replace(/\/+$/, "") || "/";
      const queryIdx = req.originalUrl.indexOf("?");
      const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
      return res.redirect(301, `${stripped}${qs}`);
    }
    next();
  });

  // 301 canonical redirects for legacy/singular storefront URLs
  const SEO_REDIRECT_MAP: Record<string, string> = {
    "/product": "/shop",
    "/products": "/shop",
    "/kit": "/kits",
    "/part": "/parts",
    "/components": "/parts",
    "/guide": "/guides",
  };
  Object.entries(SEO_REDIRECT_MAP).forEach(([fromPath, toPath]) => {
    app.get(fromPath, (req, res) => {
      const queryIdx = req.originalUrl.indexOf("?");
      const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
      res.redirect(301, `${toPath}${qs}`);
    });
  });

  const requireAuth = createRequireAuth(deps.verifyToken);
  const aiRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: "AI generation rate limit reached. Please wait a minute before trying again.",
  });
  const agentRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: "Too many AI Copilot requests. Please wait a minute before trying again.",
  });
  const trackRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: "Too many tracking requests. Please wait a moment and try again.",
  });
  const couponRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 25,
    message: "Too many coupon checks. Please wait a moment and try again.",
  });
  const geoRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
    message: "Too many location lookups. Please wait a moment and try again.",
  });
  const seenUnifiedWebhookEvents = new Set<string>();

  // IMPORTANT: Unified pluggable payment webhook MUST receive raw body BEFORE express.json().
  app.post(
    "/api/webhooks/payment",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));

        const result = await processPaymentWebhook(rawBody, req.headers, {
          seenEventIds: seenUnifiedWebhookEvents,
          adapter: deps.paymentAdapter,
          onFinalizePaidOrder: deps.onUnifiedFinalizePaidOrder,
          onMarkPaymentFailed: deps.onUnifiedMarkPaymentFailed,
        });
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("Unified payment webhook error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ ok: false, error: err?.message || "Webhook processing failed." });
      }
    }
  );

  // Helper shared by raw webhook endpoint and Admin sandbox simulator
  const executeVerifiedUpiBridgeWebhook = async (
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<{ status: number; body: Record<string, unknown> }> => {
    const secret = String(deps.upiBridgeSecret ?? process.env.UPI_BRIDGE_SECRET ?? "").trim();
    if (!secret) {
      return {
        status: 503,
        body: { ok: false, error: "UPI_BRIDGE_SECRET is not configured on the server." },
      };
    }

    const sigCheck = verifyUpiBridgeWebhook(rawBody, headers, secret);
    if (!sigCheck.valid) {
      return {
        status: 401,
        body: { ok: false, error: sigCheck.reason || "Invalid bridge webhook signature." },
      };
    }

    const parsed = parseUpiBridgePayload(rawBody);
    if (parsed.ok === false) {
      return {
        status: 400,
        body: { ok: false, error: parsed.error },
      };
    }

    if (deps.onVerifyUpiWebhook) {
      const rpcResult = await deps.onVerifyUpiWebhook(parsed.data);
      return { status: 200, body: { ok: true, ...rpcResult } };
    }

    const supabase = requireSupabaseAdmin();
    const { data, error } = await supabase.rpc("verify_upi_webhook_payment", {
      p_amount_paise: parsed.data.amountPaise,
      p_utr_number: parsed.data.utrNumber,
      p_sender_name: parsed.data.senderName,
      p_sender_vpa: parsed.data.senderVpa,
      p_source_app: parsed.data.sourceApp,
      p_raw_payload: parsed.data.rawPayload,
    });

    if (error) throw error;
    const resultObj = data && typeof data === "object" ? (data as Record<string, any>) : null;
    if (resultObj?.matched && !resultObj?.already_processed && resultObj?.order_id) {
      void notifyOrderPaymentConfirmed(String(resultObj.order_id));
    }
    return { status: 200, body: { ok: true, ...(resultObj ? resultObj : { result: data }) } };
  };

  // IMPORTANT: Android Notification Bridge webhook MUST receive raw body BEFORE express.json().
  app.post(
    "/api/webhooks/upi-bridge",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));

        const result = await executeVerifiedUpiBridgeWebhook(rawBody, req.headers);
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("UPI Bridge webhook error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "UPI bridge webhook processing failed.",
        });
      }
    }
  );

  app.use(express.json({ limit: "10mb" }));

  // --- Supabase PostgreSQL Data Store Gateway (strict per-collection auth & RLS-aligned) ---
  app.use("/api/store", createStoreRouter(deps.verifyToken));

  // --- Dedicated Native Android Mobile App API Layer (/api/mobile/*) ---
  app.use(
    "/api/mobile",
    createMobileRouter(deps.verifyToken, {
      addressStore: deps.addressStore,
      catalogFetcher: deps.mobileCatalogFetcher,
      submissionsSupabase: deps.submissionsSupabase,
      notifyAdminsFn: deps.notifyAdminsFn,
    })
  );

  // --- Server-Side Admin Role Sync (bridges ADMIN_EMAILS allowlist to Supabase public.profiles & public.users) ---
  app.post("/api/auth/sync-role", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const allowedAdmin = isUserAdmin(user);
      if (!allowedAdmin) {
        return res.json({ isAdmin: false, role: user.role || "student", claimsUpdated: false });
      }

      let profileUpdated = false;
      try {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const nowIso = new Date().toISOString();
          const emailLower = (user.email || "").toLowerCase() || null;
          const displayName = user.name || user.email?.split("@")[0] || "Admin";

          // Update public.profiles role to admin (Supabase Auth primary profile table)
          await supabase.from("profiles").upsert({
            id: user.uid,
            email: emailLower,
            full_name: displayName,
            role: "admin",
            updated_at: nowIso,
          });

          // Mirror to public.users document store for backward compatibility
          const { data: existing } = await supabase
            .from("users")
            .select("data")
            .eq("id", user.uid)
            .maybeSingle();
          const nextData = {
            ...(existing?.data || {}),
            uid: user.uid,
            email: user.email || existing?.data?.email || "",
            name: user.name || existing?.data?.name || displayName,
            role: "admin",
            updatedAt: nowIso,
          };
          await supabase.from("users").upsert({
            id: user.uid,
            email: emailLower,
            name: nextData.name,
            role: "admin",
            data: nextData,
          });
          profileUpdated = true;
        }
      } catch (dbErr: any) {
        logDbRouteError("Admin profile role sync", dbErr);
      }

      return res.json({ isAdmin: true, role: "admin", claimsUpdated: profileUpdated });
    } catch (err: any) {
      logDbRouteError("Auth sync-role error", err);
      return res.status(500).json({ error: "Unable to synchronize account role." });
    }
  });

  // --- Public Shared Coupon Validator (works for both guests in /cart and logged-in users in /checkout) ---
  app.post("/api/coupons/validate", couponRateLimit, async (req, res) => {
    try {
      const { code, subtotal, items } = req.body || {};

      let effectiveSubtotal: unknown = subtotal;
      if (
        (effectiveSubtotal === undefined || effectiveSubtotal === null || effectiveSubtotal === "") &&
        Array.isArray(items) &&
        items.length > 0 &&
        items.length <= 100
      ) {
        const supabase = requireSupabaseAdmin();
        let computed = 0;
        for (const raw of items) {
          if (!raw || typeof raw !== "object") continue;
          const qty = Math.floor(Number(raw.quantity));
          if (!Number.isFinite(qty) || qty <= 0 || qty > 100) continue;
          const productId = typeof raw.productId === "string" ? raw.productId.trim() : "";
          const projectSlug = typeof raw.projectSlug === "string" ? raw.projectSlug.trim() : "";
          if (productId) {
            const { data: prod } = await supabase
              .from("products")
              .select("price, data")
              .eq("id", productId)
              .maybeSingle();
            const unitPrice = Number(prod?.data?.price ?? prod?.price ?? 0);
            if (Number.isFinite(unitPrice) && unitPrice > 0) computed += unitPrice * qty;
          } else if (projectSlug) {
            const { data: proj } = await supabase
              .from("projects")
              .select("price, data")
              .eq("slug", projectSlug)
              .maybeSingle();
            const unitPrice = Number(proj?.data?.kitPrice ?? proj?.data?.price ?? proj?.price ?? 0);
            if (Number.isFinite(unitPrice) && unitPrice > 0) computed += unitPrice * qty;
          }
        }
        effectiveSubtotal = computed;
      }

      const lookupCoupon: CouponLookupFn = deps.lookupCouponByCode
        ? deps.lookupCouponByCode
        : async (cleanCode) => {
            const supabase = requireSupabaseAdmin();
            return lookupCouponRuleByCode(supabase, cleanCode);
          };

      const result = await validateCouponForSubtotal({
        code,
        subtotal: effectiveSubtotal,
        lookupCoupon,
      });

      if (result.ok === false) {
        return res.status(result.status).json({
          ok: false,
          error: result.error,
          ...(result.code ? { code: result.code } : {}),
          ...(result.minOrderAmount !== undefined ? { minOrderAmount: result.minOrderAmount } : {}),
        });
      }

      return res.json({
        ok: true,
        data: result.data,
      });
    } catch (err: any) {
      logDbRouteError("Validate coupon error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: status === 503 ? err.message : "Unable to validate coupon right now. Please try again.",
      });
    }
  });

  // --- Saved User Addresses CRUD (authenticated, strictly scoped to req.user.uid) ---
  app.get("/api/addresses", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const addresses = await listUserAddresses(req.user!.uid, deps.addressStore);
      return res.json({ addresses });
    } catch (err: any) {
      logDbRouteError("List addresses error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      return res.status(status).json({ error: status >= 500 ? "Unable to load saved addresses." : err.message });
    }
  });

  app.post("/api/addresses", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await createUserAddress(req.user!.uid, req.body || {}, deps.addressStore);
      return res.status(201).json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Create address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to save address." : err.message });
    }
  });

  app.patch("/api/addresses/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await updateUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        req.body || {},
        deps.addressStore
      );
      return res.json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Update address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to update address." : err.message });
    }
  });

  app.post("/api/addresses/:id/default", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await setDefaultUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        deps.addressStore
      );
      return res.json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Set default address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to set default address." : err.message });
    }
  });

  app.delete("/api/addresses/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await deleteUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        deps.addressStore
      );
      return res.json(result);
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Delete address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to delete address." : err.message });
    }
  });

  // --- Free Geocoding Proxy (Nominatim + India Post enrichment, rate-limited, SSRF-safe) ---
  app.get("/api/geo/reverse", geoRateLimit, async (req, res) => {
    try {
      const coords = parseCoordinates(req.query.lat, req.query.lng);
      if (coords.ok === false) {
        return res.status(400).json({ error: coords.error });
      }
      const data = await reverseGeocode(coords.lat, coords.lng, {
        fetcher: deps.geoFetcher,
        skipCache: Boolean(deps.geoFetcher),
      });
      return res.json({ data });
    } catch (err: any) {
      const status = Number(err?.status) || 502;
      if (status >= 500) console.error("Reverse geocode error:", err?.message || err);
      return res.status(status).json({ error: err?.message || "Unable to fetch address for this location." });
    }
  });

  app.get("/api/geo/search", geoRateLimit, async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const results = await searchPlaces(q, { fetcher: deps.geoFetcher });
      return res.json({ results });
    } catch (err: any) {
      const status = Number(err?.status) || 502;
      if (status >= 500) console.error("Place search error:", err?.message || err);
      return res.status(status).json({ error: err?.message || "Unable to search locations right now." });
    }
  });

  // --- Server-Authoritative Orders ---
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

  // --- Pluggable Payment Gateway Layer Endpoints ---
  app.post("/api/payments/initiate", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { orderId } = req.body || {};
      const cleanOrderId = typeof orderId === "string" ? orderId.trim() : "";
      if (!cleanOrderId) {
        return res.status(400).json({ error: "orderId is required." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .select("*")
        .eq("id", cleanOrderId)
        .maybeSingle();
      if (orderErr) throw orderErr;
      if (!orderRow) {
        return res.status(404).json({ error: "Order not found." });
      }
      if (orderRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "You do not have permission to pay for this order." });
      }
      if (orderRow.payment_status === "paid" || orderRow.payment_status === "verified") {
        return res.status(400).json({ error: "This order has already been paid." });
      }

      const provider = getPaymentProviderName();
      const amountInr = Number(orderRow.total_amount ?? orderRow.data?.totalAmount ?? 0);
      if (!Number.isFinite(amountInr) || amountInr <= 0) {
        return res.status(400).json({ error: "Invalid order payable amount." });
      }

      const nowIso = new Date().toISOString();
      const { data: existingSession } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("order_id", cleanOrderId)
        .eq("provider", provider)
        .in("status", ["created", "pending"])
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const orderItems =
        Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      if (existingSession && (existingSession.checkout_url || existingSession.upi_intent)) {
        return res.status(200).json({
          sessionId: existingSession.id,
          orderId: cleanOrderId,
          provider: existingSession.provider,
          amountInr: Number(existingSession.amount_inr),
          status: existingSession.status,
          gatewayOrderId: existingSession.gateway_order_id,
          checkoutUrl: existingSession.checkout_url,
          upiIntent: existingSession.upi_intent,
          clientPayload: existingSession.client_payload || {},
          expiresAt: existingSession.expires_at,
          items: orderItems,
        });
      }

      const baseAppUrl = String(
        process.env.APP_URL ||
          process.env.SITE_URL ||
          `${req.protocol}://${req.get("host")}`
      ).replace(/\/+$/, "");

      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const { data: newSession, error: insertErr } = await supabase
        .from("payment_sessions")
        .insert({
          order_id: cleanOrderId,
          user_id: orderRow.user_id,
          provider,
          amount_inr: amountInr,
          status: "created",
          expires_at: expiresAt,
        })
        .select("*")
        .single();

      if (insertErr || !newSession) throw insertErr || new Error("Failed to create payment session.");

      const returnUrl = `${baseAppUrl}/pay/${newSession.id}?returned=1`;
      const webhookUrl = `${baseAppUrl}/api/webhooks/payment`;
      const adapter = deps.paymentAdapter || getPaymentAdapter(provider);

      const initiated = await adapter.initiate({
        sessionId: newSession.id,
        orderId: cleanOrderId,
        amountInr,
        customer: {
          name: orderRow.data?.customerName || orderRow.data?.shippingAddress?.fullName,
          email: orderRow.customer_email || orderRow.data?.customerEmail,
          phone: orderRow.customer_phone || orderRow.data?.customerPhone,
        },
        returnUrl,
        webhookUrl,
      });

      const { data: updatedSession, error: updErr } = await supabase
        .from("payment_sessions")
        .update({
          status: "pending",
          gateway_order_id: initiated.gatewayOrderId,
          checkout_url: initiated.checkoutUrl || `/pay/${newSession.id}`,
          upi_intent: initiated.upiIntent || null,
          return_url: returnUrl,
          webhook_url: webhookUrl,
          client_payload: initiated.clientPayload || {},
        })
        .eq("id", newSession.id)
        .select("*")
        .single();

      if (updErr || !updatedSession) throw updErr || new Error("Failed to update payment session.");

      return res.status(200).json({
        sessionId: updatedSession.id,
        orderId: cleanOrderId,
        provider: updatedSession.provider,
        amountInr: Number(updatedSession.amount_inr),
        status: updatedSession.status,
        gatewayOrderId: updatedSession.gateway_order_id,
        checkoutUrl: updatedSession.checkout_url,
        upiIntent: updatedSession.upi_intent,
        clientPayload: updatedSession.client_payload || {},
        expiresAt: updatedSession.expires_at,
        items: orderItems,
      });
    } catch (err: any) {
      logDbRouteError("Payment initiate error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Unable to initiate payment session." });
    }
  });

  app.get("/api/payments/status/:sessionId", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!isValidUuid(sessionId)) {
        return res.status(400).json({ error: "Invalid payment session ID." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "Payment session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }

      const { data: orderRow } = await supabase
        .from("orders")
        .select("id, payment_status, total_amount, items, data")
        .eq("id", sessionRow.order_id)
        .maybeSingle();

      let currentStatus = String(sessionRow.status);
      const paymentStatus = String(orderRow?.payment_status || "pending");
      if (paymentStatus === "paid" && currentStatus !== "succeeded") {
        currentStatus = "succeeded";
      } else if (
        (currentStatus === "created" || currentStatus === "pending") &&
        new Date(sessionRow.expires_at).getTime() <= Date.now()
      ) {
        currentStatus = "expired";
        await supabase
          .from("payment_sessions")
          .update({ status: "expired" })
          .eq("id", sessionId)
          .in("status", ["created", "pending"]);
      }

      const orderItems =
        orderRow && Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : orderRow && Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      return res.status(200).json({
        sessionId: sessionRow.id,
        orderId: sessionRow.order_id,
        provider: sessionRow.provider,
        amountInr: Number(sessionRow.amount_inr ?? orderRow?.total_amount ?? 0),
        status: currentStatus,
        paymentStatus,
        gatewayOrderId: sessionRow.gateway_order_id,
        checkoutUrl: sessionRow.checkout_url,
        upiIntent: sessionRow.upi_intent,
        clientPayload: sessionRow.client_payload || {},
        items: orderItems,
        redirectUrl: currentStatus === "succeeded" ? `/order-confirmation/${sessionRow.order_id}` : null,
        expiresAt: sessionRow.expires_at,
        failureReason: sessionRow.failure_reason || null,
      });
    } catch (err: any) {
      logDbRouteError("Payment status error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Unable to fetch payment status." });
    }
  });

  app.post("/api/payments/mock-webhook", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      // Strictly gated — never callable outside mock sandbox mode
      if (getPaymentProviderName() !== "mock") {
        return res.status(403).json({
          error: "Mock webhook simulator is disabled unless PAYMENT_PROVIDER=mock.",
        });
      }

      const { sessionId, outcome } = req.body || {};
      const cleanSessionId = typeof sessionId === "string" ? sessionId.trim() : "";
      if (!isValidUuid(cleanSessionId)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      if (outcome !== "succeeded" && outcome !== "failed") {
        return res.status(400).json({ error: "outcome must be 'succeeded' or 'failed'." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("id", cleanSessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "Payment session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }
      if (sessionRow.provider !== "mock") {
        return res.status(403).json({ error: "Session does not belong to the mock gateway." });
      }

      const signed = buildSignedMockWebhook({
        orderId: sessionRow.order_id,
        sessionId: sessionRow.id,
        outcome,
      });

      // Runs through the exact same HMAC-verified, replay-protected, idempotent webhook pipeline
      const result = await processPaymentWebhook(signed.rawBody, signed.headers, {
        seenEventIds: seenUnifiedWebhookEvents,
        adapter: deps.paymentAdapter || getPaymentAdapter("mock"),
        onFinalizePaidOrder: deps.onUnifiedFinalizePaidOrder,
        onMarkPaymentFailed: deps.onUnifiedMarkPaymentFailed,
      });

      return res.status(result.status).json(result.body);
    } catch (err: any) {
      logDbRouteError("Mock webhook simulator error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Mock webhook dispatch failed." });
    }
  });

  // --- Unique-Paise Lock UPI Gateway, Realtime & Hybrid UTR Fallback Endpoints ---
  app.post("/api/payments/upi/initiate", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cleanOrderId = typeof req.body?.orderId === "string" ? req.body.orderId.trim() : "";
      if (!cleanOrderId) {
        return res.status(400).json({ error: "orderId is required." });
      }

      const upiVpa = getMerchantUpiVpa();
      if (!upiVpa || !isValidUpiVpa(upiVpa)) {
        const issue = !upiVpa ? "missing" : "invalid_format";
        console.error(
          `[UPI initiate] MERCHANT_UPI_VPA is ${issue === "missing" ? "not set" : "not a valid UPI ID format (expected name@handle)"}.`
        );
        return res.status(503).json({
          code: "UPI_NOT_CONFIGURED",
          issue,
          error:
            issue === "missing"
              ? "UPI payments are temporarily unavailable: MERCHANT_UPI_VPA is not configured on the server. Add it in your environment secrets (e.g. yourname@okicici) and restart."
              : "UPI payments are temporarily unavailable: MERCHANT_UPI_VPA has an invalid format. Use a valid UPI ID like yourname@okicici without spaces.",
        });
      }

      const merchantName = String(process.env.MERCHANT_NAME || "CraftoLearn").trim() || "CraftoLearn";
      const supabase = requireSupabaseAdmin();

      const { data, error } = await supabase.rpc("create_locked_upi_session", {
        p_order_id: cleanOrderId,
        p_user_id: req.user!.uid,
        p_upi_vpa: upiVpa,
        p_merchant_name: merchantName,
        p_ttl_minutes: 10,
      });

      if (error) {
        const msg = String(error.message || "Unable to create locked UPI session.");
        const status = /not found/i.test(msg)
          ? 404
          : /forbidden/i.test(msg)
          ? 403
          : /already been paid|invalid order|busy/i.test(msg)
          ? 400
          : 500;
        if (status >= 500) logDbRouteError("UPI initiate RPC error", error);
        return res.status(status).json({ error: msg });
      }

      const row = (data || {}) as Record<string, any>;
      const lockedPaise = Number(row.locked_amount_paise || 0);
      return res.status(200).json({
        sessionId: row.session_id,
        orderId: row.order_id,
        baseAmountPaise: Number(row.base_amount_paise || 0),
        paiseOffset: Number(row.paise_offset || 0),
        lockedAmountPaise: lockedPaise,
        formattedAmount: String(row.formatted_amount || formatPaiseInr(lockedPaise)),
        upiVpa: String(row.upi_vpa || upiVpa),
        merchantName: String(row.merchant_name || merchantName),
        upiIntent: String(row.upi_intent || ""),
        status: String(row.status || "pending"),
        expiresAt: row.expires_at,
        reused: Boolean(row.reused),
      });
    } catch (err: any) {
      logDbRouteError("UPI initiate error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to initiate UPI payment." });
    }
  });

  app.get("/api/payments/upi/status/:sessionId", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!isValidUuid(sessionId)) {
        return res.status(400).json({ error: "Invalid UPI session ID." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("upi_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "UPI session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }

      let currentStatus = String(sessionRow.status);
      if (
        currentStatus === "pending" &&
        new Date(sessionRow.expires_at).getTime() <= Date.now()
      ) {
        currentStatus = "expired";
        await supabase
          .from("upi_sessions")
          .update({ status: "expired" })
          .eq("id", sessionId)
          .eq("status", "pending");
      }

      const { data: orderRow } = await supabase
        .from("orders")
        .select("id, payment_status, total_amount, items, data")
        .eq("id", sessionRow.order_id)
        .maybeSingle();

      if (orderRow?.payment_status === "paid" && currentStatus !== "paid") {
        currentStatus = "paid";
      }

      const orderItems =
        orderRow && Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : orderRow && Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      const lockedPaise = Number(sessionRow.locked_amount_paise || 0);
      const simulatorEnabled =
        isUserAdmin(req.user) && String(process.env.ALLOW_UPI_SIMULATOR || "").trim() === "true";

      return res.status(200).json({
        sessionId: sessionRow.id,
        orderId: sessionRow.order_id,
        baseAmountPaise: Number(sessionRow.base_amount_paise || 0),
        paiseOffset: Number(sessionRow.paise_offset || 0),
        lockedAmountPaise: lockedPaise,
        formattedAmount: formatPaiseInr(lockedPaise),
        upiVpa: sessionRow.upi_vpa,
        merchantName: sessionRow.merchant_name || "CraftoLearn",
        upiIntent: sessionRow.upi_intent,
        status: currentStatus,
        paymentStatus: String(orderRow?.payment_status || "pending"),
        utrNumber: sessionRow.utr_number || null,
        matchedVia: sessionRow.matched_via || null,
        adminNote: sessionRow.admin_note || null,
        expiresAt: sessionRow.expires_at,
        paidAt: sessionRow.paid_at || null,
        items: orderItems,
        redirectUrl: currentStatus === "paid" ? `/order-confirmation/${sessionRow.order_id}` : null,
        simulatorEnabled,
      });
    } catch (err: any) {
      logDbRouteError("UPI status error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to fetch UPI session status." });
    }
  });

  app.post("/api/payments/upi/submit-utr", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
      const cleanUtr = typeof req.body?.utrNumber === "string" ? req.body.utrNumber.trim() : "";

      if (!isValidUuid(cleanSessionId)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      if (!isValidUtr(cleanUtr)) {
        return res.status(400).json({ error: "UTR must be exactly 12 numeric digits." });
      }

      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase.rpc("submit_manual_utr", {
        p_session_id: cleanSessionId,
        p_user_id: req.user!.uid,
        p_utr_number: cleanUtr,
      });

      if (error) {
        const msg = String(error.message || "Unable to submit UTR reference.");
        const status = /not found/i.test(msg)
          ? 404
          : /forbidden/i.test(msg)
          ? 403
          : /already been submitted|12-digit/i.test(msg)
          ? 400
          : 500;
        if (status >= 500) logDbRouteError("Submit manual UTR RPC error", error);
        return res.status(status).json({ error: msg });
      }

      const result = (data || {}) as Record<string, any>;
      if (result.auto_matched && !result.already_paid && result.order_id) {
        void notifyOrderPaymentConfirmed(String(result.order_id));
      } else if (!result.auto_matched && !result.already_paid) {
        void notifyAdmins({
          type: "payment",
          title: `Manual UTR Submitted for Order #${result.order_id || ""}`,
          body: `UTR ${result.utr_number || cleanUtr} needs review in your Admin Orders queue.`,
          actionUrl: "/admin/orders",
          metadata: {
            sessionId: result.session_id || cleanSessionId,
            orderId: result.order_id || null,
            utrNumber: result.utr_number || cleanUtr,
          },
        });
      }
      return res.status(200).json({
        ok: true,
        status: result.status,
        autoMatched: Boolean(result.auto_matched),
        alreadyPaid: Boolean(result.already_paid),
        sessionId: result.session_id,
        orderId: result.order_id,
        utrNumber: result.utr_number,
        redirectUrl: result.status === "paid" ? `/order-confirmation/${result.order_id}` : null,
      });
    } catch (err: any) {
      logDbRouteError("Submit manual UTR error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to submit UTR reference." });
    }
  });

  app.get(
    "/api/admin/upi/review-queue",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = requireSupabaseAdmin();
        const [sessionsRes, creditsRes] = await Promise.all([
          supabase
            .from("upi_sessions")
            .select("*")
            .eq("status", "manual_review")
            .order("updated_at", { ascending: false })
            .limit(100),
          supabase
            .from("unmatched_upi_credits")
            .select("*")
            .eq("reconciled", false)
            .order("received_at", { ascending: false })
            .limit(100),
        ]);

        if (sessionsRes.error) throw sessionsRes.error;
        if (creditsRes.error) throw creditsRes.error;

        const sessions = sessionsRes.data || [];
        const credits = creditsRes.data || [];
        const orderIds = Array.from(new Set(sessions.map((s: any) => s.order_id).filter(Boolean)));

        let ordersMap = new Map<string, any>();
        if (orderIds.length > 0) {
          const { data: orderRows, error: ordErr } = await supabase
            .from("orders")
            .select("id, customer_email, customer_phone, total_amount, payment_status, data")
            .in("id", orderIds);
          if (ordErr) throw ordErr;
          for (const row of orderRows || []) {
            ordersMap.set(row.id, row);
          }
        }

        const queue = sessions.map((s: any) => {
          const ord = ordersMap.get(s.order_id);
          const lockedPaise = Number(s.locked_amount_paise || 0);
          const hints = credits.filter(
            (c: any) =>
              Number(c.amount_paise) === lockedPaise ||
              (s.utr_number && c.utr_number && c.utr_number === s.utr_number)
          );

          return {
            sessionId: s.id,
            orderId: s.order_id,
            userId: s.user_id,
            customerName:
              ord?.data?.shippingAddress?.fullName ||
              ord?.data?.customerName ||
              ord?.customer_email ||
              "Customer",
            customerEmail: ord?.customer_email || ord?.data?.customerEmail || "",
            customerPhone: ord?.customer_phone || ord?.data?.customerPhone || "",
            lockedAmountPaise: lockedPaise,
            formattedAmount: formatPaiseInr(lockedPaise),
            utrNumber: s.utr_number || "",
            status: s.status,
            submittedAt: s.updated_at,
            expiresAt: s.expires_at,
            matchingCreditHints: hints.map((h: any) => ({
              id: h.id,
              amountPaise: Number(h.amount_paise),
              formattedAmount: formatPaiseInr(Number(h.amount_paise)),
              utrNumber: h.utr_number || null,
              senderName: h.sender_name || null,
              senderVpa: h.sender_vpa || null,
              sourceApp: h.source_app || null,
              receivedAt: h.received_at,
              exactAmountMatch: Number(h.amount_paise) === lockedPaise,
              exactUtrMatch: Boolean(s.utr_number && h.utr_number === s.utr_number),
            })),
          };
        });

        const unmatchedCredits = credits.map((c: any) => ({
          id: c.id,
          amountPaise: Number(c.amount_paise),
          formattedAmount: formatPaiseInr(Number(c.amount_paise)),
          utrNumber: c.utr_number || null,
          senderName: c.sender_name || null,
          senderVpa: c.sender_vpa || null,
          sourceApp: c.source_app || null,
          receivedAt: c.received_at,
        }));

        return res.status(200).json({ queue, unmatchedCredits });
      } catch (err: any) {
        logDbRouteError("Admin UPI review queue error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load UTR review queue." });
      }
    }
  );

  app.post(
    "/api/admin/upi/resolve",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
        const action = typeof req.body?.action === "string" ? req.body.action.trim().toLowerCase() : "";
        const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : null;

        if (!isValidUuid(cleanSessionId)) {
          return res.status(400).json({ error: "Valid sessionId is required." });
        }
        if (action !== "approve" && action !== "reject") {
          return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
        }

        const supabase = requireSupabaseAdmin();
        const { data, error } = await supabase.rpc("admin_resolve_manual_utr", {
          p_session_id: cleanSessionId,
          p_action: action,
          p_admin_note: note,
        });

        if (error) {
          const msg = String(error.message || "Unable to resolve manual UTR review.");
          const status = /not found/i.test(msg)
            ? 404
            : /cannot reject|action must/i.test(msg)
            ? 400
            : 500;
          if (status >= 500) logDbRouteError("Admin resolve UTR RPC error", error);
          return res.status(status).json({ error: msg });
        }

        const result = (data || {}) as Record<string, any>;
        if (!result.already_processed && result.order_id) {
          if (action === "approve") {
            void notifyOrderPaymentConfirmed(String(result.order_id));
          } else if (action === "reject") {
            void (async () => {
              const { data: sessionRow } = await supabase
                .from("upi_sessions")
                .select("user_id")
                .eq("id", cleanSessionId)
                .maybeSingle();
              if (sessionRow?.user_id) {
                await createNotification({
                  userId: String(sessionRow.user_id),
                  type: "payment",
                  title: `Payment Review Update for Order #${result.order_id}`,
                  body: note
                    ? `Your submitted UTR could not be verified: ${note}`
                    : "Your submitted UTR could not be verified. Please re-check your 12-digit UTR or contact support.",
                  actionUrl: `/pay/${cleanSessionId}`,
                  metadata: { sessionId: cleanSessionId, orderId: result.order_id, action: "reject" },
                });
              }
            })();
          }
        }
        return res.status(200).json({
          ok: true,
          status: result.status,
          alreadyProcessed: Boolean(result.already_processed),
          sessionId: result.session_id,
          orderId: result.order_id,
          utrNumber: result.utr_number || null,
        });
      } catch (err: any) {
        logDbRouteError("Admin resolve UTR error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to resolve UTR review." });
      }
    }
  );

  // Admin-only Sandbox Bridge Simulator (strictly gated by ALLOW_UPI_SIMULATOR === 'true')
  app.post(
    "/api/payments/upi/simulate-bridge",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        if (String(process.env.ALLOW_UPI_SIMULATOR || "").trim() !== "true") {
          return res.status(403).json({
            error: "UPI bridge simulator is disabled. Set ALLOW_UPI_SIMULATOR=true for sandbox testing.",
          });
        }

        const secret = String(deps.upiBridgeSecret ?? process.env.UPI_BRIDGE_SECRET ?? "").trim();
        if (!secret) {
          return res.status(503).json({
            error: "UPI_BRIDGE_SECRET is not configured on the server.",
          });
        }

        const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
        let amountPaise: number | null =
          Number.isInteger(req.body?.amountPaise) && req.body.amountPaise > 0
            ? req.body.amountPaise
            : null;
        let utrNumber =
          typeof req.body?.utrNumber === "string" && isValidUtr(req.body.utrNumber)
            ? req.body.utrNumber.trim()
            : `${Math.floor(100000000000 + Math.random() * 899999999999)}`;

        if (cleanSessionId) {
          if (!isValidUuid(cleanSessionId)) {
            return res.status(400).json({ error: "Invalid sessionId." });
          }
          const supabase = requireSupabaseAdmin();
          const { data: sessionRow, error: sessErr } = await supabase
            .from("upi_sessions")
            .select("id, locked_amount_paise, status")
            .eq("id", cleanSessionId)
            .maybeSingle();
          if (sessErr) throw sessErr;
          if (!sessionRow) {
            return res.status(404).json({ error: "UPI session not found." });
          }
          amountPaise = Number(sessionRow.locked_amount_paise);
        }

        if (!amountPaise || amountPaise <= 0) {
          return res.status(400).json({ error: "Provide a valid sessionId or positive integer amountPaise." });
        }

        const rawPayload = JSON.stringify({
          amount_paise: amountPaise,
          utr_number: utrNumber,
          sender_name: "Sandbox Bridge Tester",
          sender_vpa: "sandbox@upi",
          source_app: "craftolearn_simulator",
          simulated_by: req.user!.email || req.user!.uid,
        });

        const signed = signUpiBridgeWebhook({ rawBody: rawPayload, secret });
        const result = await executeVerifiedUpiBridgeWebhook(signed.rawBody, signed.headers);
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("UPI simulate-bridge error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Bridge simulation failed." });
      }
    }
  );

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
      const cert = await verifyCertificateServer(
        String(req.params.certId || ""),
        deps.submissionsSupabase
      );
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

  // --- CraftoLearn V9: 5-Day Expiring Photo Submission Review & Daily Cleanup Cron ---
  app.get("/api/cron/cleanup-submissions", async (req, res) => {
    try {
      const configuredSecret = String(process.env.CRON_SECRET || "").trim();
      if (!configuredSecret) {
        return res.status(503).json({
          ok: false,
          error: "CRON_SECRET is not configured on the server.",
        });
      }
      const authHeader = String(req.headers.authorization || "").trim();
      const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : "";
      const expectedDigest = crypto.createHash("sha256").update(configuredSecret, "utf8").digest();
      const providedDigest = crypto.createHash("sha256").update(bearerToken || "__missing__", "utf8").digest();
      if (!bearerToken || !crypto.timingSafeEqual(expectedDigest, providedDigest)) {
        return res.status(401).json({ ok: false, error: "Unauthorized cron invocation." });
      }

      const summary = await cleanupExpiredSubmissionPhotos(deps.submissionsSupabase);
      return res.json({ ok: true, data: summary });
    } catch (err: any) {
      logDbRouteError("GET /api/cron/cleanup-submissions error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Failed to clean up expired submission photos.",
      });
    }
  });

  app.get(
    "/api/admin/submissions",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const statusFilter = typeof req.query.status === "string" ? req.query.status : "all";
        const submissions = await listAdminSubmissions({
          supabase: deps.submissionsSupabase,
          status: statusFilter,
        });
        return res.json({ ok: true, data: submissions });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/submissions error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to load build submissions.",
        });
      }
    }
  );

  app.post(
    "/api/admin/submissions/:id/review",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const submissionId = String(req.params.id || "").trim();
        const action = String(req.body?.action || "").trim().toLowerCase();
        const note = typeof req.body?.note === "string" ? req.body.note : "";
        const result = await reviewSubmission({
          supabase: deps.submissionsSupabase,
          submissionId,
          action: action === "approve" ? "approve" : action === "reject" ? "reject" : (action as any),
          note,
          adminUserId: req.user!.uid,
          adminName: req.user!.name || req.user!.email || "CraftoLearn Review Board",
          notifyStudentFn: deps.notifyStudentFn,
        });
        return res.json({ ok: true, data: result });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("POST /api/admin/submissions/:id/review error", err);
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to review submission.",
        });
      }
    }
  );

  app.get("/api/learn/:slug", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const slug = String(req.params.slug || "").trim();
      const payload = await getStudentLearnPayload({
        supabase: deps.submissionsSupabase,
        userId: req.user!.uid,
        projectSlug: slug,
        isAdmin: isUserAdmin(req.user),
      });
      return res.json({ ok: true, data: payload });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("GET /api/learn/:slug error", err);
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to load Digital Lab.",
      });
    }
  });

  app.post("/api/learn/:slug/submit", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const slug = String(req.params.slug || "").trim();
      const body = req.body || {};
      const submitted = await submitBuildPhoto({
        supabase: deps.submissionsSupabase,
        userId: req.user!.uid,
        userEmail: String(req.user!.email || ""),
        userName: String(req.user!.name || "Student Maker"),
        isAdmin: isUserAdmin(req.user),
        projectSlug: slug,
        fileBase64: body.fileBase64 ?? body.photoBase64 ?? body.imageBase64,
        contentType: body.contentType ?? body.mimeType,
        buildNote: body.buildNote ?? body.note ?? "",
        notifyAdminsFn: deps.notifyAdminsFn,
      });
      return res.status(201).json({ ok: true, data: submitted });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("POST /api/learn/:slug/submit error", err);
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to submit build photo.",
      });
    }
  });

  // --- Real-Time User Notifications REST API (Web) ---
  app.get("/api/notifications", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = requireSupabaseAdmin();
      const userId = req.user!.uid;
      const limitParam = Math.min(Math.max(Number(req.query.limit) || 40, 1), 100);

      const { data: rows, error } = await supabase
        .from("user_notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limitParam);

      if (error) throw error;
      const notifications = (rows || []).map(normalizeNotificationRow);
      const unreadCount = notifications.reduce((acc, n) => acc + (n.isRead ? 0 : 1), 0);

      return res.json({ notifications, unreadCount });
    } catch (err: any) {
      logDbRouteError("GET /api/notifications error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to load notifications." });
    }
  });

  app.post("/api/notifications/read-all", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("user_id", req.user!.uid)
        .eq("is_read", false);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("POST /api/notifications/read-all error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to update notifications." });
    }
  });

  app.post("/api/notifications/:id/read", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const notifId = String(req.params.id || "").trim();
      if (!isValidUuid(notifId)) {
        return res.status(400).json({ error: "Invalid notification ID." });
      }
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("id", notifId)
        .eq("user_id", req.user!.uid);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("POST /api/notifications/:id/read error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to mark notification as read." });
    }
  });

  app.delete("/api/notifications/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const notifId = String(req.params.id || "").trim();
      if (!isValidUuid(notifId)) {
        return res.status(400).json({ error: "Invalid notification ID." });
      }
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .delete()
        .eq("id", notifId)
        .eq("user_id", req.user!.uid);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("DELETE /api/notifications/:id error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to delete notification." });
    }
  });

  // --- Admin Storage Pipeline (catalog-media, public images only, max 5 MB) ---
  app.post(
    "/api/admin/upload",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { fileBase64, fileName, contentType, folder } = req.body || {};
        if (typeof fileBase64 !== "string" || !fileBase64.trim()) {
          return res.status(400).json({ error: "fileBase64 is required." });
        }

        const cleanedBase64 = fileBase64.includes(",")
          ? fileBase64.slice(fileBase64.indexOf(",") + 1)
          : fileBase64.trim();

        const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
        if (estimatedBytes > MAX_CATALOG_UPLOAD_BYTES + 1024) {
          return res.status(400).json({ error: "Image file exceeds the 5 MB upload limit." });
        }

        const buffer = Buffer.from(cleanedBase64, "base64");
        const uploaded = await uploadCatalogMediaBuffer({
          buffer,
          fileName: typeof fileName === "string" ? fileName : "upload.webp",
          contentType: typeof contentType === "string" ? contentType : "",
          folder: typeof folder === "string" ? folder : "products",
        });

        return res.status(201).json({
          ok: true,
          url: uploaded.url,
          path: uploaded.path,
          bucket: uploaded.bucket,
        });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("POST /api/admin/upload error", err);
        return res.status(status).json({ error: err?.message || "Image upload failed." });
      }
    }
  );

  app.delete(
    "/api/admin/upload",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const target = String(req.body?.url || req.body?.path || "").trim();
        if (!target) {
          return res.status(400).json({ error: "url or path is required." });
        }
        const result = await deleteCatalogMediaObject(target);
        return res.json({ ok: true, ...result });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("DELETE /api/admin/upload error", err);
        return res.status(status).json({ error: err?.message || "Unable to delete image." });
      }
    }
  );

  // --- Admin Notification Broadcast & History ---
  app.get(
    "/api/admin/notifications/recent",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = requireSupabaseAdmin();
        const { data: rows, error } = await supabase
          .from("user_notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50);
        if (error) throw error;
        return res.json({
          notifications: (rows || []).map(normalizeNotificationRow),
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/notifications/recent error", err);
        return res.status(500).json({ error: err?.message || "Unable to load notification log." });
      }
    }
  );

  app.post(
    "/api/admin/notifications/broadcast",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const target = String(req.body?.target || "all").trim().toLowerCase();
        const title = String(req.body?.title || "").trim().slice(0, 180);
        const body = String(req.body?.body || "").trim().slice(0, 600);
        const actionUrl = typeof req.body?.actionUrl === "string" ? req.body.actionUrl.trim() : "";
        const allowedTypes = new Set<NotificationType>([
          "order",
          "payment",
          "shipping",
          "lab",
          "stock",
          "promo",
          "system",
        ]);
        const rawType = String(req.body?.type || "promo").trim().toLowerCase() as NotificationType;
        const type: NotificationType = allowedTypes.has(rawType) ? rawType : "system";

        if (!title || !body) {
          return res.status(400).json({ error: "Both title and body are required." });
        }

        const supabase = requireSupabaseAdmin();
        let targetUserIds: string[] = [];

        if (target === "user") {
          const explicitUid = String(req.body?.userId || "").trim();
          const email = String(req.body?.email || "").trim().toLowerCase();
          if (explicitUid) {
            targetUserIds = [explicitUid];
          } else if (email) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("id")
              .eq("email", email)
              .maybeSingle();
            if (prof?.id) {
              targetUserIds = [String(prof.id)];
            } else {
              const { data: usr } = await supabase
                .from("users")
                .select("id")
                .ilike("email", email)
                .maybeSingle();
              if (usr?.id) targetUserIds = [String(usr.id)];
            }
          }
          if (targetUserIds.length === 0) {
            return res.status(404).json({ error: "Target user not found." });
          }
        } else {
          const [profRes, usrRes] = await Promise.all([
            supabase.from("profiles").select("id"),
            supabase.from("users").select("id"),
          ]);
          const unique = new Set<string>();
          for (const r of profRes.data || []) if (r?.id) unique.add(String(r.id));
          for (const r of usrRes.data || []) if (r?.id) unique.add(String(r.id));
          targetUserIds = Array.from(unique);
        }

        if (targetUserIds.length === 0) {
          return res.json({ ok: true, sentCount: 0 });
        }

        const safeAction =
          actionUrl && actionUrl.startsWith("/") && !actionUrl.startsWith("//")
            ? actionUrl.slice(0, 300)
            : /^https?:\/\//i.test(actionUrl)
            ? actionUrl.slice(0, 500)
            : null;

        const batchRows = targetUserIds.map((uid) => ({
          user_id: uid,
          type,
          title,
          body,
          action_url: safeAction,
          metadata: {
            broadcast: target !== "user",
            sentBy: req.user!.email || req.user!.uid,
          },
        }));

        const { error } = await supabase.from("user_notifications").insert(batchRows);
        if (error) throw error;

        void (async () => {
          try {
            const channelId = resolvePushChannelId(type, false);
            if (target === "user") {
              await sendPushToUser(targetUserIds[0], {
                type,
                title,
                body,
                actionUrl: safeAction,
                channelId,
                isAdmin: false,
              });
            } else {
              const { data: tokenRows } = await supabase
                .from("user_device_tokens")
                .select("fcm_token")
                .limit(2000);
              const tokens = (tokenRows || [])
                .map((r: any) => String(r?.fcm_token || ""))
                .filter(Boolean);
              if (tokens.length > 0) {
                await sendPushToTokens(tokens, {
                  type,
                  title,
                  body,
                  actionUrl: safeAction,
                  channelId,
                  isAdmin: false,
                });
              }
            }
          } catch (pushErr: any) {
            console.warn("[FCM] Broadcast push dispatch failed:", pushErr?.message || pushErr);
          }
        })();

        return res.status(201).json({ ok: true, sentCount: batchRows.length });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/notifications/broadcast error", err);
        return res.status(500).json({ error: err?.message || "Unable to broadcast notification." });
      }
    }
  );

  // --- Unified Admin Catalog Single-Source-of-Truth API (products kit <-> projects lab) ---
  app.get(
    "/api/admin/catalog/kits",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const kits = await listAdminCatalogKits(supabase);
        return res.status(200).json({
          ok: true,
          count: kits.length,
          kits,
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/catalog/kits error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load admin kits." });
      }
    }
  );

  app.post(
    "/api/admin/catalog/sync-kits",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const result = await syncAllKitsToProjects(supabase);
        seoCatalogCache = null;
        return res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/catalog/sync-kits error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to sync project kits." });
      }
    }
  );

  app.post(
    "/api/admin/catalog/kits/:productId/ensure-project",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = String(req.params.productId || "").trim();
        if (!productId) {
          return res.status(400).json({ error: "productId is required." });
        }
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const { data: productRow, error } = await supabase
          .from("products")
          .select("*")
          .eq("id", productId)
          .maybeSingle();
        if (error) throw error;
        if (!productRow) {
          return res.status(404).json({ error: "Product kit not found." });
        }
        const syncResult = await syncProductKitToProject(supabase, productRow);
        if (!syncResult) {
          return res.status(400).json({
            error: "Only product_type='kit' items can have a Digital Lab project.",
          });
        }
        seoCatalogCache = null;
        return res.status(200).json({ ok: true, ...syncResult });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/catalog/kits/:productId/ensure-project error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to ensure Digital Lab project." });
      }
    }
  );

  // Multi-Provider Autonomous AI Ops Agent ("CraftoLearn Admin Copilot")
  app.use(
    "/api/admin/ai-agent",
    requireAuth,
    requireAdmin,
    agentRateLimit,
    createAdminAgentRouter({
      supabaseOverride: deps.adminAgentSupabase || deps.adminCatalogSupabase,
      fetchImpl: deps.aiFetchImpl,
      actionSecret: deps.adminAgentActionSecret,
      onInvalidateSeoCache: () => {
        seoCatalogCache = null;
      },
    })
  );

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

  let seoCatalogCache: {
    expiresAt: number;
    data: { products: SeoCatalogProduct[]; projects: SeoCatalogProject[] };
  } | null = null;

  const fetchPublishedSeoCatalog = async (): Promise<{
    products: SeoCatalogProduct[];
    projects: SeoCatalogProject[];
  }> => {
    if (typeof deps.seoCatalogFetcher === "function") {
      return deps.seoCatalogFetcher();
    }
    if (seoCatalogCache && Date.now() < seoCatalogCache.expiresAt) {
      return seoCatalogCache.data;
    }

    const products: SeoCatalogProduct[] = [];
    const projects: SeoCatalogProject[] = [];

    if (isSupabaseConfigured()) {
      try {
        const supabase = getSupabaseAdmin();
        const [prodRes, projRes] = await Promise.all([
          supabase
            .from("products")
            .select("id, slug, updated_at, name, data")
            .eq("status", "published")
            .limit(1000),
          supabase
            .from("projects")
            .select("id, slug, updated_at, title, data")
            .eq("status", "published")
            .limit(1000),
        ]);

        if (!prodRes.error && Array.isArray(prodRes.data)) {
          for (const row of prodRes.data) {
            const d = (row as any)?.data || {};
            const image =
              d.thumbnail ||
              (Array.isArray(d.images) && d.images[0]) ||
              null;
            const rawPrice = typeof d.price === "number" ? d.price : Number(d.price);
            const rawCompare =
              typeof d.compareAtPrice === "number" ? d.compareAtPrice : Number(d.compareAtPrice);
            const rawStock = typeof d.stock === "number" ? d.stock : Number(d.stock ?? 1);
            const isPart = d.productType === "part" || d.product_type === "part";
            const reviewCount = Number(d.reviewCount ?? d.ratingCount ?? 0);
            const averageRating = Number(d.averageRating ?? d.rating ?? 0);
            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;

            products.push({
              id: String((row as any)?.id || (row as any)?.slug || ""),
              slug: String((row as any)?.slug || ""),
              name: String((row as any)?.name || d.name || (row as any)?.slug || ""),
              description: String(d.description || ""),
              shortDescription: String(d.shortDescription || ""),
              category: String(d.categoryName || d.category || ""),
              productType: isPart ? "part" : "kit",
              price: Number.isFinite(rawPrice) ? rawPrice : undefined,
              compareAtPrice: Number.isFinite(rawCompare) ? rawCompare : undefined,
              stock: Number.isFinite(rawStock) ? rawStock : 1,
              image,
              sku: String(d.sku || (row as any)?.id || (row as any)?.slug || ""),
              updatedAt: (row as any)?.updated_at || null,
              projectId: d.projectId || null,
              reviewCount: Number.isFinite(reviewCount) && reviewCount > 0 ? reviewCount : undefined,
              averageRating: Number.isFinite(averageRating) && averageRating > 0 ? averageRating : undefined,
              faqs,
            });
          }
        }

        if (!projRes.error && Array.isArray(projRes.data)) {
          for (const row of projRes.data) {
            const d = (row as any)?.data || {};
            const image = d.coverImage || d.thumbnail || null;
            const rawPrice = typeof d.price === "number" ? d.price : Number(d.price);
            const rawStock = typeof d.stock === "number" ? d.stock : Number(d.stock ?? 1);
            const rawComponents = Array.isArray(d.components)
              ? d.components
              : Array.isArray(d.bom)
                ? d.bom
                : Array.isArray(d.kitContents)
                  ? d.kitContents
                  : [];
            const components = rawComponents
              .map((c: any) =>
                typeof c === "string"
                  ? { name: c }
                  : c?.name
                    ? { name: String(c.name), quantity: c.quantity ?? c.qty }
                    : null
              )
              .filter(Boolean) as Array<{ name: string; quantity?: string | number }>;
            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;

            projects.push({
              id: String((row as any)?.id || (row as any)?.slug || ""),
              slug: String((row as any)?.slug || ""),
              title: String((row as any)?.title || d.title || (row as any)?.slug || ""),
              description: String(d.description || ""),
              shortDescription: String(d.shortDescription || ""),
              category: String(d.category || ""),
              difficulty: d.difficulty ? String(d.difficulty) : undefined,
              estimatedTime: d.estimatedTime ? String(d.estimatedTime) : undefined,
              image,
              price: Number.isFinite(rawPrice) ? rawPrice : undefined,
              stock: Number.isFinite(rawStock) ? rawStock : 1,
              updatedAt: (row as any)?.updated_at || null,
              components,
              faqs,
              learningObjectives: Array.isArray(d.learningObjectives)
                ? d.learningObjectives.map((x: any) => String(x)).filter(Boolean)
                : undefined,
            });
          }
        }
      } catch (err) {
        console.warn("SEO catalog Supabase lookup skipped:", (err as Error)?.message || err);
      }
    }

    const result = { products, projects };
    if (products.length > 0 || projects.length > 0) {
      seoCatalogCache = { expiresAt: Date.now() + 5 * 60 * 1000, data: result };
    }
    return result;
  };

  app.get("/api/feeds/google-merchant.xml", async (_req, res) => {
    const { products } = await fetchPublishedSeoCatalog();
    const xml = buildGoogleMerchantXml(products);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(xml);
  });

  app.get("/sitemap.xml", async (_req, res) => {
    const baseUrl = getCanonicalSiteUrl();
    const { products: rawProducts, projects: rawProjects } = await fetchPublishedSeoCatalog();
    const products: SitemapRecord[] = rawProducts.map((p) => ({
      slug: p.slug,
      updatedAt: p.updatedAt,
      title: p.name,
      image: p.image,
    }));
    const projects: SitemapRecord[] = rawProjects.map((p) => ({
      slug: p.slug,
      updatedAt: p.updatedAt,
      title: p.title,
      image: p.image,
    }));

    const xml = buildSitemapXml({ baseUrl, products, projects, guides: projects });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(xml);
  });

  app.get("/robots.txt", (_req, res) => {
    const robots = buildRobotsTxt(getCanonicalSiteUrl());
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(robots);
  });

  app.get("/llms.txt", async (_req, res) => {
    const { products, projects } = await fetchPublishedSeoCatalog();
    const content = buildDynamicLlmsTxt({ products, projects });
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(content);
  });

  app.get("/api/health", (_req, res) => {
    const supabaseHealth = getSupabaseHealthInfo();
    const upiHealth = getUpiHealthInfo();
    res.status(200).json({
      status: "ok",
      database: "supabase",
      databaseConfigured: supabaseHealth.databaseConfigured,
      keyMode: supabaseHealth.keyMode,
      hasUrl: supabaseHealth.hasUrl,
      hasSecretKey: supabaseHealth.hasSecretKey,
      hasPublishableKey: supabaseHealth.hasPublishableKey,
      missingEnvVars: supabaseHealth.missingEnvVars,
      upiConfigured: upiHealth.upiConfigured,
      upiConfigIssue: upiHealth.upiConfigIssue,
      vercel: Boolean(process.env.VERCEL),
    });
  });

  const handleCrawlerHtmlRequest = async (req: express.Request, res: express.Response) => {
    const rawHtml = loadDistIndexHtmlTemplate(deps.htmlTemplate);
    try {
      const cleanPath = (req.path || "/").replace(/\/+$/, "") || "/";
      const baseUrl = CANONICAL_SITE_URL;

      if (isNoIndexPath(cleanPath)) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "private, no-store");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: "CraftoLearn",
            description: "CraftoLearn account, cart, and order management.",
            canonicalUrl: `${baseUrl}${cleanPath}`,
            noindex: true,
          })
        );
        return;
      }

      const seoCatMatch = cleanPath.match(/^\/(kits|parts)\/([^/]+)$/);
      if (seoCatMatch) {
        const type = seoCatMatch[1] === "kits" ? "kit" : "part";
        const category = getSeoCategoryBySlug(type, decodeURIComponent(seoCatMatch[2]));
        if (category) {
          const { products } = await fetchPublishedSeoCatalog();
          const matching = products
            .filter((p) => (p.productType === "part" ? "part" : "kit") === type)
            .filter((p) =>
              matchesSeoCategory(`${p.name} ${p.category || ""} ${p.shortDescription || ""} ${p.description || ""}`, category)
            );
          const displayItems = matching.length > 0 ? matching : products.filter((p) => (p.productType === "part" ? "part" : "kit") === type);
          const siblingLinks = (type === "kit" ? KIT_SEO_CATEGORIES : PART_SEO_CATEGORIES).map((c) => ({
            label: c.label,
            href: c.path,
          }));

          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
          res.status(200).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: category.title,
              description: category.metaDescription,
              keywords: category.keywords,
              canonicalUrl: `${baseUrl}${category.path}`,
              structuredData: buildServerCategoryStructuredData(category, displayItems),
              rootFallbackHtml: buildRootFallbackHtml({
                h1: category.h1,
                summary: `${category.metaDescription} ${category.bottomGuideParagraphs[0]}`,
                links: siblingLinks,
                items: displayItems.slice(0, 16).map((item) => ({
                  title: item.name,
                  href: `/product/${encodeURIComponent(item.slug)}`,
                  subtitle: item.price ? `₹${item.price}` : undefined,
                })),
                faqs: category.faqs,
              }),
            })
          );
          return;
        }
      }

      const guideDetailMatch = cleanPath.match(/^\/guides\/([^/]+)$/);
      if (guideDetailMatch) {
        const slug = decodeURIComponent(guideDetailMatch[1]);
        const canonicalUrl = `${baseUrl}/guides/${encodeURIComponent(slug)}`;
        const { projects } = await fetchPublishedSeoCatalog();
        const found = projects.find((p) => p.slug === slug);
        if (found) {
          const rawDesc = String(found.shortDescription || found.description || found.title)
            .replace(/\s+/g, " ")
            .trim();
          const desc = rawDesc.slice(0, 160);
          const fullImg = found.image
            ? /^https?:\/\//i.test(found.image)
              ? found.image
              : `${baseUrl}${found.image.startsWith("/") ? found.image : `/${found.image}`}`
            : undefined;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
          res.status(200).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: `${found.title} — Wiring & Build Guide | CraftoLearn`,
              description: desc,
              keywords: `CraftoLearn, ${found.title}, Arduino project guide India, DIY electronics wiring, BOM`,
              canonicalUrl,
              ogImage: fullImg,
              ogType: "article",
              structuredData: buildServerGuideStructuredData(found),
              rootFallbackHtml: buildRootFallbackHtml({
                h1: `${found.title} — Build Guide & BOM`,
                summary: rawDesc,
                links: [
                  { label: "All Build Guides", href: "/guides" },
                  { label: "Browse Complete Project Kits", href: "/kits" },
                  { label: "Buy Individual Spare Parts", href: "/parts" },
                ],
                items: (found.components || []).slice(0, 15).map((c) => ({
                  title: c.name,
                  href: `/parts?q=${encodeURIComponent(c.name)}`,
                  subtitle: c.quantity ? `Qty: ${c.quantity}` : undefined,
                })),
                faqs: found.faqs,
              }),
            })
          );
          return;
        }
      }

      const staticPreset = STATIC_PAGE_META_MAP[cleanPath];
      if (staticPreset) {
        const canonicalUrl = cleanPath === "/" ? `${baseUrl}/` : `${baseUrl}${cleanPath}`;
        let itemList: Array<{ name: string; slug: string; price?: number; image?: string | null }> | undefined;
        let fallbackLinks: Array<{ label: string; href: string }> = getAllSeoCategoryLinks();
        if (cleanPath === "/") {
          fallbackLinks = [
            { label: "Complete Project Kits", href: "/kits" },
            { label: "Spare Parts & Sensors", href: "/parts" },
            { label: "Public Build Guides", href: "/guides" },
            ...getAllSeoCategoryLinks(),
          ];
        } else if (cleanPath === "/kits" || cleanPath === "/parts" || cleanPath === "/shop" || cleanPath === "/guides") {
          const { products, projects } = await fetchPublishedSeoCatalog();
          if (cleanPath === "/guides") {
            itemList = projects.slice(0, 20).map((g) => ({
              name: g.title,
              slug: g.slug,
              image: g.image,
            }));
          } else {
            const filtered =
              cleanPath === "/shop"
                ? products
                : products.filter((p) => (p.productType === "part" ? "/parts" : "/kits") === cleanPath);
            itemList = filtered.slice(0, 20).map((p) => ({
              name: p.name,
              slug: p.slug,
              price: p.price,
              image: p.image,
            }));
          }
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: staticPreset.title,
            description: staticPreset.description,
            keywords: staticPreset.keywords,
            canonicalUrl,
            structuredData: buildStaticPageStructuredData(cleanPath, itemList),
            rootFallbackHtml: buildRootFallbackHtml({
              h1: staticPreset.h1 || staticPreset.title,
              summary: staticPreset.description,
              links: fallbackLinks,
              items: itemList?.map((it) => ({
                title: it.name,
                href: `${cleanPath === "/guides" ? "/guides" : "/product"}/${encodeURIComponent(it.slug)}`,
                subtitle: it.price ? `₹${it.price}` : undefined,
              })),
            }),
          })
        );
        return;
      }

      const prodMatch = cleanPath.match(/^\/(?:product|products)\/([^/]+)$/);
      if (prodMatch) {
        const slug = decodeURIComponent(prodMatch[1]);
        const canonicalUrl = `${baseUrl}/product/${encodeURIComponent(slug)}`;

        if (typeof deps.seoCatalogFetcher === "function") {
          const { products } = await deps.seoCatalogFetcher();
          const p = products.find((item) => item.slug === slug || item.id === slug);
          if (p) {
            if (p.slug && p.slug !== slug && !isUuidString(p.slug)) {
              return res.redirect(301, `/product/${encodeURIComponent(p.slug)}`);
            }
            const rawDesc = String(p.shortDescription || p.description || p.name).replace(/\s+/g, " ").trim();
            const desc = rawDesc.slice(0, 160);
            const isPart = p.productType === "part";
            const priceLabel = p.price && p.price > 0 ? ` — ₹${p.price.toLocaleString("en-IN")}` : "";
            const fullImg = p.image
              ? /^https?:\/\//i.test(p.image)
                ? p.image
                : `${baseUrl}${p.image.startsWith("/") ? p.image : `/${p.image}`}`
              : undefined;
            const reviewStats =
              p.reviewCount && p.reviewCount > 0 && p.averageRating && p.averageRating > 0
                ? { reviewCount: p.reviewCount, averageRating: p.averageRating }
                : undefined;

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${p.name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: "product",
                priceAmount: p.price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name: p.name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: isPart ? "Spare Parts" : "Project Kits",
                  categoryPath: isPart ? "/parts" : "/kits",
                  sku: p.sku || p.id || slug,
                  image: fullImg,
                  price: p.price,
                  inStock: (p.stock ?? 1) > 0,
                  isLearningKit: !isPart && Boolean(p.projectId),
                  reviewStats,
                  faqs: p.faqs,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: p.name,
                  summary: rawDesc,
                  priceText: p.price ? `₹${p.price.toLocaleString("en-IN")}` : undefined,
                  availabilityText: (p.stock ?? 1) > 0 ? "In Stock" : "Out of Stock",
                  links: [
                    { label: isPart ? "All Spare Parts" : "All Project Kits", href: isPart ? "/parts" : "/kits" },
                    { label: "Public Build Guides", href: "/guides" },
                  ],
                  faqs: p.faqs,
                }),
              })
            );
            return;
          }
        }

        if (isSupabaseConfigured()) {
          const supabase = getSupabaseAdmin();
          let { data, error } = await supabase
            .from("products")
            .select("id, name, slug, data")
            .eq("slug", slug)
            .eq("status", "published")
            .maybeSingle();

          if (!error && !data && isUuidString(slug)) {
            const byId = await supabase
              .from("products")
              .select("id, name, slug, data")
              .eq("id", slug)
              .eq("status", "published")
              .maybeSingle();
            if (!byId.error && byId.data) {
              data = byId.data;
              const resolvedSlug = String((byId.data as any).slug || (byId.data as any).data?.slug || "").trim();
              if (resolvedSlug && resolvedSlug !== slug && !isUuidString(resolvedSlug)) {
                return res.redirect(301, `/product/${encodeURIComponent(resolvedSlug)}`);
              }
            }
          }

          if (!error && data) {
            const d = (data as any).data || {};
            const name = String((data as any).name || d.name || slug);
            const rawDesc = String(d.shortDescription || d.description || name).replace(/\s+/g, " ").trim();
            const desc = rawDesc.slice(0, 160);
            const img = d.thumbnail || (Array.isArray(d.images) && d.images[0]) || undefined;
            const fullImg = img
              ? /^https?:\/\//i.test(img)
                ? img
                : `${baseUrl}${img.startsWith("/") ? img : `/${img}`}`
              : undefined;
            const price = typeof d.price === "number" ? d.price : Number(d.price) || undefined;
            const stock = typeof d.stock === "number" ? d.stock : Number(d.stock ?? 1);
            const isPart = d.productType === "part" || d.product_type === "part";
            const priceLabel = price && price > 0 ? ` — ₹${price.toLocaleString("en-IN")}` : "";
            const reviewCount = Number(d.reviewCount ?? d.ratingCount ?? 0);
            const averageRating = Number(d.averageRating ?? d.rating ?? 0);
            const reviewStats =
              reviewCount > 0 && averageRating > 0 ? { reviewCount, averageRating } : undefined;
            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: "product",
                priceAmount: price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: isPart ? "Spare Parts" : "Project Kits",
                  categoryPath: isPart ? "/parts" : "/kits",
                  sku: String(d.sku || (data as any).id || slug),
                  image: fullImg,
                  price,
                  inStock: stock > 0,
                  isLearningKit: !isPart && Boolean(d.projectId),
                  reviewStats,
                  faqs,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: name,
                  summary: rawDesc,
                  priceText: price ? `₹${price.toLocaleString("en-IN")}` : undefined,
                  availabilityText: stock > 0 ? "In Stock" : "Out of Stock",
                  links: [
                    { label: isPart ? "All Spare Parts" : "All Project Kits", href: isPart ? "/parts" : "/kits" },
                    { label: "Public Build Guides", href: "/guides" },
                  ],
                  faqs,
                }),
              })
            );
            return;
          }

          if (!error && !data) {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.status(404).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: "Product Not Found | CraftoLearn",
                description: "The requested hardware kit or spare part was not found.",
                canonicalUrl,
                noindex: true,
              })
            );
            return;
          }
        }
      }

      const projMatch = cleanPath.match(/^\/projects\/([^/]+)$/);
      if (projMatch) {
        const slug = decodeURIComponent(projMatch[1]);
        const canonicalUrl = `${baseUrl}/projects/${encodeURIComponent(slug)}`;
        if (isSupabaseConfigured()) {
          const { data, error } = await getSupabaseAdmin()
            .from("projects")
            .select("id, title, slug, data")
            .eq("slug", slug)
            .eq("status", "published")
            .maybeSingle();

          if (!error && data) {
            const d = (data as any).data || {};
            const name = String(d.metaTitle || (data as any).title || slug);
            const rawDesc = String(d.metaDescription || d.shortDescription || d.description || name)
              .replace(/\s+/g, " ")
              .trim();
            const desc = rawDesc.slice(0, 160);
            const img = d.coverImage || d.thumbnail || undefined;
            const fullImg = img
              ? /^https?:\/\//i.test(img)
                ? img
                : `${baseUrl}${img.startsWith("/") ? img : `/${img}`}`
              : undefined;
            const price = typeof d.price === "number" ? d.price : Number(d.price) || undefined;
            const stock = typeof d.stock === "number" ? d.stock : Number(d.stock ?? 1);
            const priceLabel = price && price > 0 ? ` — ₹${price.toLocaleString("en-IN")}` : "";

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: price && price > 0 ? "product" : "article",
                priceAmount: price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: "Project Kits",
                  categoryPath: "/kits",
                  sku: String(d.sku || (data as any).id || slug),
                  image: fullImg,
                  price,
                  inStock: stock > 0,
                  isLearningKit: true,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: name,
                  summary: rawDesc,
                  priceText: price ? `₹${price.toLocaleString("en-IN")}` : undefined,
                  links: [
                    { label: "Read Public Build Guide", href: `/guides/${encodeURIComponent(slug)}` },
                    { label: "Complete Project Kits", href: "/kits" },
                  ],
                }),
              })
            );
            return;
          }

          if (!error && !data) {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.status(404).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: "Project Not Found | CraftoLearn",
                description: "The requested STEM project guide was not found.",
                canonicalUrl,
                noindex: true,
              })
            );
            return;
          }
        }
      }

      if (cleanPath.startsWith("/verify-certificate")) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: STATIC_PAGE_META_MAP["/verify-certificate"].title,
            description: STATIC_PAGE_META_MAP["/verify-certificate"].description,
            canonicalUrl: `${baseUrl}/verify-certificate`,
            rootFallbackHtml: buildRootFallbackHtml({
              h1: "Verify a CraftoLearn STEM Certificate",
              summary: STATIC_PAGE_META_MAP["/verify-certificate"].description,
            }),
          })
        );
        return;
      }

      if (cleanPath.startsWith("/learn/")) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: STATIC_PAGE_META_MAP["/learn"].title,
            description: STATIC_PAGE_META_MAP["/learn"].description,
            canonicalUrl: `${baseUrl}${cleanPath}`,
          })
        );
        return;
      }

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(200).send(
        injectRouteMetaIntoHtml(rawHtml, {
          title: STATIC_PAGE_META_MAP["/"].title,
          description: STATIC_PAGE_META_MAP["/"].description,
          canonicalUrl: `${baseUrl}${cleanPath === "/" ? "/" : cleanPath}`,
          rootFallbackHtml: buildRootFallbackHtml({
            h1: STATIC_PAGE_META_MAP["/"].h1 || STATIC_PAGE_META_MAP["/"].title,
            summary: STATIC_PAGE_META_MAP["/"].description,
            links: getAllSeoCategoryLinks(),
          }),
        })
      );
    } catch {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(200).send(rawHtml);
    }
  };

  if (process.env.VERCEL || process.env.NODE_ENV === "production" || deps.enableHtmlMetaRoutes) {
    app.get(
      [
        "/",
        "/kits",
        "/kits/:category",
        "/parts",
        "/parts/:category",
        "/guides",
        "/guides/:slug",
        "/shop",
        "/projects",
        "/projects/:slug",
        "/product/:slug",
        "/products/:slug",
        "/learn",
        "/learn/:slug",
        "/about",
        "/faq",
        "/contact",
        "/shipping",
        "/returns",
        "/privacy",
        "/terms",
        "/verify-certificate",
        "/verify-certificate/:id",
      ],
      handleCrawlerHtmlRequest
    );
  }

  (app as any).locals.handleCrawlerHtmlRequest = handleCrawlerHtmlRequest;

  return app;
}

export const app = createApp();
export default app;

async function startServer() {
  if (process.env.VERCEL) {
    return;
  }

  const portArgIdx = process.argv.indexOf('--port');
  const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get(/.*/, (req, res) => {
      const handler = (app as any).locals?.handleCrawlerHtmlRequest;
      if (typeof handler === "function") {
        return handler(req, res);
      }
      return res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

if (
  !process.env.VERCEL &&
  process.env.NODE_ENV !== "test" &&
  !process.env.SKIP_SERVER_AUTOSTART
) {
  startServer();
}
