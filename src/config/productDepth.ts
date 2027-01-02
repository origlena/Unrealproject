import type { Product } from '../types';
import {
  ALL_SEO_CATEGORIES,
  matchesSeoCategory,
  type SeoCategoryConfig,
  type SeoCategoryFaq,
} from './seoCategories.js';
import { resolveCanonicalSlug } from './slugAliases.js';
import { CONCEPT_PARTS_MANIFEST } from './conceptPartsManifest.js';

export interface ProductSpecRow {
  label: string;
  value: string;
}

export interface ProductDepthEntry {
  specs: readonly ProductSpecRow[];
  boxContents: readonly string[];
  categorySlug: string;
}

export interface ResolvedProductDepth {
  specs: ProductSpecRow[];
  boxContents: string[];
  category: SeoCategoryConfig | null;
  faqs: readonly SeoCategoryFaq[];
  faqHeading: string;
}

const CHECK_DS = 'Check datasheet (varies by batch/module revision)';

const PRODUCT_DEPTH_BY_CANONICAL_SLUG: Readonly<Record<string, ProductDepthEntry>> = {
  // === 2 Project Kits ===
  'smart-ultrasonic-parking-assistant-arduino-uno': {
    categorySlug: 'arduino',
    specs: [
      { label: 'Product Type', value: 'Complete DIY Project Kit' },
      { label: 'Core Controller', value: 'Arduino Uno compatible board (5V logic)' },
      { label: 'Primary Sensor', value: 'Ultrasonic distance sensor (HC-SR04 class)' },
      { label: 'Operating Voltage', value: '5V DC (USB or regulated 5V supply)' },
      { label: 'Indicators / Output', value: 'Buzzer & LED visual alert stages' },
      { label: 'Learning Guide', value: '5-Step Learn guide with wiring, code & viva notes' },
      { label: 'Exact Range / Current Draw', value: CHECK_DS },
    ],
    boxContents: [
      'Arduino Uno compatible microcontroller board',
      'Ultrasonic distance sensor module',
      'Buzzer & indicator LEDs with jumper wires',
      '5-Step Learn guide access (wiring, code & viva Q&A)',
    ],
  },
  'smart-auto-plant-watering-system-kit': {
    categorySlug: 'esp32-iot',
    specs: [
      { label: 'Product Type', value: 'Complete DIY Project Kit' },
      { label: 'Core Controller', value: 'ESP32 development board (3.3V logic, Wi-Fi/BLE)' },
      { label: 'Primary Sensor', value: 'Soil moisture sensor module (analog/digital)' },
      { label: 'Actuator', value: 'Mini DC water pump via relay/driver stage' },
      { label: 'Operating Voltage', value: 'Low-voltage DC only — 3.3V ESP32 GPIO (never 230V AC mains)' },
      { label: 'Learning Guide', value: '5-Step Learn guide with wiring, code & viva notes' },
      { label: 'Pump Flow Rate / Thresholds', value: CHECK_DS },
    ],
    boxContents: [
      'ESP32 development board (3.3V logic, Wi-Fi/BLE)',
      'Soil moisture sensor module',
      'Mini DC water pump, tubing & relay/switching stage',
      'Jumper wires & basic build accessories',
      '5-Step Learn guide access (wiring, code & viva Q&A)',
    ],
  },

  // === 3 Core Boards ===
  'arduino-uno-r3-microcontroller-board': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Development Board (Spare Part)' },
      { label: 'Logic Level', value: '5V TTL' },
      { label: 'USB Interface', value: 'USB serial programming (Arduino IDE)' },
      { label: 'I/O Interfaces', value: 'Digital, Analog (ADC), PWM, UART, I2C, SPI' },
      { label: 'Input Supply & Regulator', value: CHECK_DS },
      { label: 'Clock / Flash / Pin Current', value: CHECK_DS },
    ],
    boxContents: [
      '1 × Arduino Uno R3 compatible development board',
      'USB cable / header accessories included only if listed in product description',
    ],
  },
  'arduino-mega-2560-prototyping-board': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Development Board (Spare Part)' },
      { label: 'Logic Level', value: '5V TTL' },
      { label: 'USB Interface', value: 'USB serial programming (Arduino IDE)' },
      { label: 'I/O Interfaces', value: 'Expanded Digital/Analog, PWM, multiple UART, I2C, SPI' },
      { label: 'Input Supply & Regulator', value: CHECK_DS },
      { label: 'Exact Current Limits / Dimensions', value: CHECK_DS },
    ],
    boxContents: [
      '1 × Arduino Mega 2560 compatible prototyping board',
      'USB cable / extra headers included only if listed in product description',
    ],
  },
  'esp32-nodemcu-development-board-2': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Wi-Fi & Bluetooth Dev Board (Spare Part)' },
      { label: 'GPIO Logic Level', value: '3.3V only (do not feed 5V directly to GPIOs)' },
      { label: 'Wireless Connectivity', value: 'Wi-Fi & Bluetooth / BLE' },
      { label: 'I/O Interfaces', value: 'GPIO, ADC, PWM, UART, I2C, SPI' },
      { label: 'USB-to-Serial IC / Pinout', value: CHECK_DS },
      { label: 'Peak TX Current / Supply Limits', value: CHECK_DS },
    ],
    boxContents: [
      '1 × ESP32 NodeMCU compatible development board',
      'USB cable / extra headers included only if listed in product description',
    ],
  },

  // === 40 Concept Parts ===
  'arduino-nano-r3-ch340': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Compact Microcontroller Board' },
      { label: 'Logic Level', value: '5V TTL' },
      { label: 'USB-to-Serial Chip', value: 'CH340 (may require CH340 driver on PC)' },
      { label: 'I/O Interfaces', value: 'Digital, Analog, PWM, UART, I2C, SPI' },
      { label: 'Supply Voltage / Pinout', value: CHECK_DS },
    ],
    boxContents: ['1 × Nano R3 CH340 board (check header soldering status on batch)'],
  },
  'arduino-pro-mini': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Compact Microcontroller Board' },
      { label: 'Logic Level', value: '5V or 3.3V variant — check board marking' },
      { label: 'Programming Interface', value: 'External USB-to-TTL adapter (no onboard USB)' },
      { label: 'I/O Interfaces', value: 'Digital, Analog, PWM, UART, I2C, SPI' },
      { label: 'Clock Speed / Voltage Limit', value: CHECK_DS },
    ],
    boxContents: ['1 × Pro Mini board (external USB-to-TTL programmer sold separately)'],
  },
  'esp8266-nodemcu': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Wi-Fi Microcontroller Board' },
      { label: 'GPIO Logic Level', value: '3.3V only (do not feed 5V directly to GPIOs)' },
      { label: 'Wireless Connectivity', value: 'Wi-Fi (2.4 GHz)' },
      { label: 'I/O Interfaces', value: 'GPIO, UART, I2C, SPI, single ADC' },
      { label: 'USB-Serial IC & Pin Current', value: CHECK_DS },
    ],
    boxContents: ['1 × ESP8266 NodeMCU Wi-Fi development board'],
  },
  'esp32-cam': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'Wi-Fi + Camera Module' },
      { label: 'GPIO Logic Level', value: '3.3V only' },
      { label: 'Wireless Connectivity', value: 'Wi-Fi & Bluetooth / BLE' },
      { label: 'Programming Interface', value: 'External USB-to-TTL adapter (no onboard USB)' },
      { label: 'Camera Sensor / Power Draw', value: CHECK_DS },
    ],
    boxContents: ['1 × ESP32-CAM module (check if OV2640 lens/programmer base is listed separately)'],
  },
  'raspberry-pi-pico': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'RP2040 Microcontroller Board' },
      { label: 'GPIO Logic Level', value: '3.3V only (not 5V tolerant)' },
      { label: 'USB Interface', value: 'USB device/programming (MicroPython / C++ / Arduino)' },
      { label: 'I/O Interfaces', value: 'GPIO, ADC, PWM, UART, I2C, SPI' },
      { label: 'Header Soldering / Supply Limits', value: CHECK_DS },
    ],
    boxContents: ['1 × RP2040 Pico development board'],
  },
  atmega328p: {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'DIP-28 Microcontroller IC' },
      { label: 'Package', value: 'DIP-28 through-hole IC' },
      { label: 'Logic / Operating Voltage', value: CHECK_DS },
      { label: 'Bootloader Status', value: 'Check product description / test before circuit use' },
      { label: 'Pin Current / Clock Ratings', value: CHECK_DS },
    ],
    boxContents: ['1 × ATmega328P DIP-28 microcontroller IC (anti-static packed)'],
  },
  'ch340-usb-ttl': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'USB-to-TTL Serial Adapter' },
      { label: 'Interface', value: 'USB to UART (TX / RX / GND / VCC)' },
      { label: 'Chipset', value: 'CH340 series (driver may be required on Windows/macOS)' },
      { label: 'Logic Voltage Selection', value: 'Check jumper/switch before connecting (3.3V vs 5V)' },
      { label: 'Max Output Current', value: CHECK_DS },
    ],
    boxContents: ['1 × CH340 USB-to-TTL adapter module'],
  },
  'stm32-blue-pill': {
    categorySlug: 'microcontrollers',
    specs: [
      { label: 'Product Type', value: 'ARM Development Board' },
      { label: 'GPIO Logic Level', value: '3.3V logic (verify 5V tolerance per pin in datasheet)' },
      { label: 'Programming Interface', value: 'SWD programmer or serial bootloader' },
      { label: 'I/O Interfaces', value: 'GPIO, ADC, PWM, UART, I2C, SPI' },
      { label: 'MCU Revision / Flash Size', value: CHECK_DS },
    ],
    boxContents: ['1 × STM32 Blue Pill compatible development board'],
  },
  'dht11-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Temperature & Humidity Sensor' },
      { label: 'Interface', value: 'Single-wire digital output' },
      { label: 'Typical Supply', value: 'Low-voltage DC (commonly 3.3V–5V; verify module PCB)' },
      { label: 'Accuracy / Range / Sampling Rate', value: CHECK_DS },
    ],
    boxContents: ['1 × DHT11 sensor module or bare sensor (as pictured/listed)'],
  },
  'dht22-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Temperature & Humidity Sensor' },
      { label: 'Interface', value: 'Single-wire digital output' },
      { label: 'Typical Supply', value: 'Low-voltage DC (commonly 3.3V–5V; verify module PCB)' },
      { label: 'Accuracy / Range / Pull-up Resistor', value: CHECK_DS },
    ],
    boxContents: ['1 × DHT22 sensor module or bare sensor (as pictured/listed)'],
  },
  'hc-sr04-ultrasonic-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Ultrasonic Distance Sensor' },
      { label: 'Interface', value: 'Digital Trig / Echo pulse pins' },
      { label: 'Logic Compatibility', value: '5V standard — use voltage divider for 3.3V ESP32 Echo pin' },
      { label: 'Measuring Range & Current Draw', value: CHECK_DS },
    ],
    boxContents: ['1 × HC-SR04 ultrasonic distance sensor module'],
  },
  'pir-motion-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Passive Infrared Motion Sensor' },
      { label: 'Interface', value: 'Digital HIGH/LOW trigger output' },
      { label: 'Adjustments', value: 'Check PCB potentiometers for sensitivity & delay' },
      { label: 'Supply Voltage & Detection Range', value: CHECK_DS },
    ],
    boxContents: ['1 × PIR motion sensor module with Fresnel dome'],
  },
  'mq2-gas-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Gas & Smoke Sensor Module' },
      { label: 'Interface', value: 'Analog (AO) & Digital comparator (DO) outputs' },
      { label: 'Usage Note', value: 'Educational demos only — not a certified safety alarm' },
      { label: 'Heater Current / Preheat / Sensitivity', value: CHECK_DS },
    ],
    boxContents: ['1 × MQ-2 gas & smoke sensor module'],
  },
  'mq135-air-quality-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Air Quality Sensor Module' },
      { label: 'Interface', value: 'Analog (AO) & Digital comparator (DO) outputs' },
      { label: 'Usage Note', value: 'Educational demos only — not a calibrated safety instrument' },
      { label: 'Heater Current / Preheat / Calibration', value: CHECK_DS },
    ],
    boxContents: ['1 × MQ-135 air quality sensor module'],
  },
  'soil-moisture-sensor-module': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Soil Moisture Sensor Module' },
      { label: 'Interface', value: 'Analog (AO) & Digital threshold (DO) outputs' },
      { label: 'Operating Voltage', value: 'Low-voltage DC (verify probe & comparator board rating)' },
      { label: 'Probe Material / Lifespan', value: CHECK_DS },
    ],
    boxContents: ['1 × Soil moisture probe & comparator module'],
  },
  'ldr-module': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Light Sensor (LDR) Module' },
      { label: 'Interface', value: 'Digital (DO) and/or Analog (AO) output — check module pins' },
      { label: 'Operating Voltage', value: 'Low-voltage DC (typically 3.3V–5V)' },
      { label: 'Response Curve / Threshold Pot', value: CHECK_DS },
    ],
    boxContents: ['1 × LDR light sensor module'],
  },
  'ir-obstacle-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'IR Obstacle Avoidance Sensor' },
      { label: 'Interface', value: 'Digital output (threshold adjustable via onboard pot)' },
      { label: 'Operating Voltage', value: 'Low-voltage DC (typically 3.3V–5V)' },
      { label: 'Detection Distance (surface-dependent)', value: CHECK_DS },
    ],
    boxContents: ['1 × IR obstacle avoidance sensor module'],
  },
  'bmp280-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'Barometric Pressure & Temp Sensor' },
      { label: 'Interface', value: 'I2C / SPI (check module PCB breakout)' },
      { label: 'Logic Level', value: '3.3V sensor IC — verify onboard level shifting before 5V use' },
      { label: 'Pressure / Temp Accuracy & I2C Address', value: CHECK_DS },
    ],
    boxContents: ['1 × BMP280 sensor module'],
  },
  'mpu6050-sensor': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: '6-Axis Accelerometer & Gyroscope IMU' },
      { label: 'Interface', value: 'I2C (SDA / SCL)' },
      { label: 'Logic Level', value: '3.3V IC (verify regulator/pull-ups on breakout board)' },
      { label: 'Noise / Range / I2C Address (0x68/0x69)', value: CHECK_DS },
    ],
    boxContents: ['1 × MPU6050 6-axis IMU module'],
  },
  'rfid-rc522': {
    categorySlug: 'sensors',
    specs: [
      { label: 'Product Type', value: 'RFID Reader / Writer Module' },
      { label: 'Interface', value: 'SPI' },
      { label: 'Operating Voltage', value: '3.3V supply — do not power directly from 5V' },
      { label: 'Frequency / Read Range / Included Tags', value: CHECK_DS },
    ],
    boxContents: ['1 × RC522 RFID reader module (check description for card/keyfob extras)'],
  },
  'sg90-servo-motor': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'Micro Positional Servo Motor' },
      { label: 'Control Interface', value: 'PWM servo signal (3-wire: Signal / VCC / GND)' },
      { label: 'Supply Note', value: 'Check voltage rating; avoid stalling rotor under load' },
      { label: 'Torque / Speed / Stall Current', value: CHECK_DS },
    ],
    boxContents: ['1 × SG90 micro servo motor with standard horn kit if included by batch'],
  },
  'mg996r-servo-motor': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'Metal-Gear Servo Motor' },
      { label: 'Control Interface', value: 'PWM servo signal (3-wire: Signal / VCC / GND)' },
      { label: 'Supply Note', value: 'Use external regulated DC supply — do not power from board 5V pin' },
      { label: 'Torque / Stall Current / Rotation Angle', value: CHECK_DS },
    ],
    boxContents: ['1 × MG996R metal-gear servo motor'],
  },
  'bo-dc-gear-motor': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'Brushed DC Gear Motor' },
      { label: 'Drive Requirement', value: 'Requires motor driver (e.g., L298N/L293D) — never direct GPIO' },
      { label: 'Shaft / Gear Ratio', value: CHECK_DS },
      { label: 'Voltage / RPM / Stall Current', value: CHECK_DS },
    ],
    boxContents: ['1 × BO DC gear motor (wheel/bracket sold separately unless listed)'],
  },
  'l298n-motor-driver': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'Dual H-Bridge Motor Driver Module' },
      { label: 'Control Interface', value: 'Logic direction pins + PWM enable pins' },
      { label: 'Safety Note', value: 'Share GND between microcontroller and external motor supply' },
      { label: 'Max Voltage Drop / Continuous Current', value: CHECK_DS },
    ],
    boxContents: ['1 × L298N dual H-bridge motor driver module'],
  },
  'l293d-motor-module': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'H-Bridge Motor Driver Module / IC' },
      { label: 'Control Interface', value: 'Logic direction & PWM inputs' },
      { label: 'Safety Note', value: 'Power motors from separate supply and tie GND together' },
      { label: 'Current Limit / Thermal Protection', value: CHECK_DS },
    ],
    boxContents: ['1 × L293D motor driver module'],
  },
  '28byj48-stepper-uln2003': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: 'Geared Stepper Motor + Driver Set' },
      { label: 'Control Interface', value: '4-phase digital step pulses via ULN2003 board' },
      { label: 'Supply Note', value: 'Verify 5V vs 12V coil marking before powering' },
      { label: 'Steps per Rev / Holding Torque', value: CHECK_DS },
    ],
    boxContents: ['1 × 28BYJ-48 stepper motor', '1 × ULN2003 driver board'],
  },
  'ssd1306-oled-display': {
    categorySlug: 'displays-modules',
    specs: [
      { label: 'Product Type', value: 'OLED Display Module' },
      { label: 'Interface', value: 'I2C (typical 4-pin module — verify PCB pin labels)' },
      { label: 'Pinout / Address / Supply Voltage', value: CHECK_DS },
      { label: 'Screen Color & Controller Revision', value: CHECK_DS },
    ],
    boxContents: ['1 × 0.96" SSD1306 OLED display module'],
  },
  'lcd-16x2-i2c': {
    categorySlug: 'displays-modules',
    specs: [
      { label: 'Product Type', value: 'Character LCD with I2C Backpack' },
      { label: 'Interface', value: 'I2C (VCC, GND, SDA, SCL)' },
      { label: 'Typical Supply', value: '5V DC (verify backlight & contrast pot on PCB)' },
      { label: 'I2C Address (0x27 / 0x3F vary by chip)', value: CHECK_DS },
    ],
    boxContents: ['1 × 16×2 character LCD with I2C adapter backpack'],
  },
  '7-segment-module': {
    categorySlug: 'displays-modules',
    specs: [
      { label: 'Product Type', value: '4-Digit 7-Segment Display Module' },
      { label: 'Interface', value: 'Check driver IC marking on PCB (e.g., TM1637 / MAX7219)' },
      { label: 'Supply Voltage & Current Draw', value: CHECK_DS },
    ],
    boxContents: ['1 × 4-digit 7-segment display module'],
  },
  'active-buzzer': {
    categorySlug: 'displays-modules',
    specs: [
      { label: 'Product Type', value: 'Active Buzzer Module' },
      { label: 'Control Interface', value: 'Digital HIGH/LOW trigger (check active-HIGH vs active-LOW)' },
      { label: 'Supply Voltage & Sound Level', value: CHECK_DS },
    ],
    boxContents: ['1 × Active buzzer module'],
  },
  'rgb-led-module': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'RGB LED Module' },
      { label: 'Control Interface', value: '3× PWM/digital channels + common pin' },
      { label: 'Common Pin & Resistor Check', value: 'Verify common cathode vs anode & onboard resistors' },
      { label: 'Forward Voltage / Current Rating', value: CHECK_DS },
    ],
    boxContents: ['1 × RGB LED module'],
  },
  'mb102-breadboard': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Solderless Prototyping Breadboard' },
      { label: 'Format', value: '830-point layout with power rails' },
      { label: 'Usage Note', value: 'Low-voltage prototyping only (check max current per rail)' },
      { label: 'Spring Clip Rating / Dimensions', value: CHECK_DS },
    ],
    boxContents: ['1 × MB102 830-point solderless breadboard'],
  },
  'jumper-wires-40pc': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Prototyping Jumper Wire Ribbon' },
      { label: 'Pack Count', value: '40 wires (ribbon strip)' },
      { label: 'Connector Type & Length', value: CHECK_DS },
      { label: 'Wire Gauge / Current Rating', value: CHECK_DS },
    ],
    boxContents: ['1 × 40-piece jumper wire strip'],
  },
  'resistor-kit': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Assorted Resistor Pack' },
      { label: 'Usage', value: 'Current limiting, pull-ups, pull-downs & voltage dividers' },
      { label: 'Values, Tolerance & Wattage', value: CHECK_DS },
    ],
    boxContents: ['1 × Assorted resistor pack (verify values with color bands or multimeter)'],
  },
  'led-kit': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Assorted 5mm LED Pack' },
      { label: 'Polarity Note', value: 'Always use a current-limiting resistor in series' },
      { label: 'Forward Voltage / Color Mix / Quantity', value: CHECK_DS },
    ],
    boxContents: ['1 × Assorted 5mm LED pack'],
  },
  'push-button-kit': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Tactile Push Button Assortment' },
      { label: 'Switch Type', value: 'Momentary SPST tactile switch' },
      { label: 'Dimensions / Cap Colors / Current Rating', value: CHECK_DS },
    ],
    boxContents: ['1 × Tactile push button kit'],
  },
  'relay-module-1ch-5v': {
    categorySlug: 'motors-drivers',
    specs: [
      { label: 'Product Type', value: '1-Channel 5V Relay Module' },
      { label: 'Control Interface', value: 'Digital signal (check active-LOW vs active-HIGH jumper)' },
      { label: 'Safety Note', value: 'Student builds: low-voltage DC loads only. AC mains requires qualified adults.' },
      { label: 'Coil Current / Contact Rating', value: CHECK_DS },
    ],
    boxContents: ['1 × 1-channel 5V relay module'],
  },
  'lm2596-buck-converter': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'DC-DC Step-Down (Buck) Converter' },
      { label: 'Operation', value: 'Adjustable output via multiturn potentiometer' },
      { label: 'Setup Note', value: 'Always measure output voltage with a multimeter before connecting boards' },
      { label: 'Input Range / Max Current / Ripple', value: CHECK_DS },
    ],
    boxContents: ['1 × LM2596 step-down buck converter module'],
  },
  '18650-battery-holder': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: '18650 Cell Holder' },
      { label: 'Safety Note', value: 'Cells not included unless stated. Verify polarity before wiring.' },
      { label: 'Slot Count / Series-Parallel / Wire Lead Gauge', value: CHECK_DS },
    ],
    boxContents: ['1 × 18650 battery holder (Li-ion cells sold separately unless listed)'],
  },
  'digital-multimeter': {
    categorySlug: 'breadboards-wires',
    specs: [
      { label: 'Product Type', value: 'Compact Digital Multimeter (Tool)' },
      { label: 'Common Checks', value: 'DC/AC voltage, resistance & continuity (varies by model)' },
      { label: 'Safety Note', value: 'Student use: low-voltage circuits only. Check probe rating before measuring.' },
      { label: 'Exact Ranges, Accuracy & CAT Rating', value: CHECK_DS },
    ],
    boxContents: ['1 × Compact digital multimeter (check listing for test leads & battery status)'],
  },
};

export const ALL_PRODUCT_DEPTH_SLUGS: readonly string[] = Object.keys(
  PRODUCT_DEPTH_BY_CANONICAL_SLUG
);

export function getConceptPartSlugList(): readonly string[] {
  return CONCEPT_PARTS_MANIFEST.map((p) => p.slug);
}

export interface PrimaryCategoryProductLike {
  id?: string | null;
  slug?: string | null;
  name?: string | null;
  title?: string | null;
  category?: string | null;
  categoryName?: string | null;
  productType?: string | null;
  product_type?: string | null;
}

/**
 * Resolves a product's SINGLE primary SEO category (never leaking across
 * secondary tags or description keywords).
 * Priority:
 *   1. Canonical productDepth categorySlug (all 45 catalog SKUs)
 *   2. Exact primary category/categoryName field match
 *   3. Product name/title fallback (only when category label is empty/unmatched)
 */
export function getPrimarySeoCategory(
  product: PrimaryCategoryProductLike | null | undefined,
  explicitType?: 'kit' | 'part'
): SeoCategoryConfig | null {
  if (!product || typeof product !== 'object') return null;
  const pType: 'kit' | 'part' =
    explicitType ||
    (product.productType === 'part' || product.product_type === 'part' ? 'part' : 'kit');

  const rawSlug = String(product.slug || product.id || '').trim();
  if (rawSlug) {
    const canonicalSlug = resolveCanonicalSlug('product', rawSlug).toLowerCase();
    const depthEntry = PRODUCT_DEPTH_BY_CANONICAL_SLUG[canonicalSlug];
    if (depthEntry?.categorySlug) {
      const hit = ALL_SEO_CATEGORIES.find(
        (c) => c.type === pType && c.slug === depthEntry.categorySlug
      );
      if (hit) return hit;
    }
  }

  const primaryCatLabel = String(product.categoryName || product.category || '').trim();
  if (primaryCatLabel) {
    const hit = ALL_SEO_CATEGORIES.find(
      (c) => c.type === pType && matchesSeoCategory(primaryCatLabel, c)
    );
    if (hit) return hit;
  }

  const titleOnly = String(product.name || product.title || rawSlug).trim();
  if (titleOnly) {
    const hit = ALL_SEO_CATEGORIES.find(
      (c) => c.type === pType && matchesSeoCategory(titleOnly, c)
    );
    if (hit) return hit;
  }

  return null;
}

/**
 * Returns true strictly when `category` is the product's primary SEO category.
 */
export function matchesPrimarySeoCategory(
  product: PrimaryCategoryProductLike | null | undefined,
  category: SeoCategoryConfig,
  explicitType?: 'kit' | 'part'
): boolean {
  const primary = getPrimarySeoCategory(product, explicitType || category.type);
  return Boolean(primary && primary.slug === category.slug && primary.type === category.type);
}

/**
 * Resolves honest generic specs, fallback box contents, and category FAQs
 * for any product (supporting both canonical slugs and legacy/DB alias slugs).
 * Never invents unverified ratings, dimensions, or certifications.
 */
export function getProductDepth(
  product: Partial<Product> | null | undefined
): ResolvedProductDepth {
  const isPart = Boolean(
    product && (product.productType === 'part' || product.product_type === 'part')
  );
  const pType = isPart ? 'part' : 'kit';
  const rawSlug = String(product?.slug || product?.id || '').trim();
  const canonicalSlug = rawSlug
    ? resolveCanonicalSlug('product', rawSlug).toLowerCase()
    : '';

  const entry = canonicalSlug ? PRODUCT_DEPTH_BY_CANONICAL_SLUG[canonicalSlug] : undefined;

  const blob = `${product?.name || ''} ${product?.categoryName || ''} ${product?.shortDescription || ''} ${product?.description || ''} ${rawSlug}`.toLowerCase();

  let category: SeoCategoryConfig | null = null;
  if (entry?.categorySlug) {
    category =
      ALL_SEO_CATEGORIES.find((c) => c.slug === entry.categorySlug) || null;
  }
  if (!category) {
    category =
      ALL_SEO_CATEGORIES.find(
        (c) => c.type === pType && matchesSeoCategory(blob, c)
      ) ||
      ALL_SEO_CATEGORIES.find((c) => c.type === pType) ||
      null;
  }

  const specs: ProductSpecRow[] = entry
    ? entry.specs.map((row) => ({ ...row }))
    : [
        {
          label: 'Product Type',
          value: isPart ? 'Spare Electronic Component' : 'DIY STEM Project Kit',
        },
        {
          label: 'Category',
          value: String(product?.categoryName || category?.label || 'STEM Hardware'),
        },
        {
          label: 'Operating Voltage & Pinout',
          value: CHECK_DS,
        },
        {
          label: 'Detailed Electrical Specs',
          value: CHECK_DS,
        },
      ];

  const boxContents: string[] = entry
    ? [...entry.boxContents]
    : isPart
      ? [
          `1 × ${String(product?.name || 'Hardware component')}`,
          'Standalone spare part — accessories or cables included only if listed.',
        ]
      : [
          `Core hardware components for ${String(product?.name || 'this project kit')}`,
          '5-Step Learn guide access (wiring, code & troubleshooting)',
        ];

  const faqs = category?.faqs || [];
  const faqHeading = category
    ? `Frequently Asked Questions — ${category.label}`
    : 'Frequently Asked Questions';

  return {
    specs,
    boxContents,
    category,
    faqs,
    faqHeading,
  };
}

/**
 * Parses DB `specs` entries (strings like "Operating Voltage: 5V" or raw strings)
 * into clean label/value rows without inventing missing values.
 */
export function normalizeSpecRows(
  rawSpecs: readonly string[],
  fallbackRows: readonly ProductSpecRow[]
): ProductSpecRow[] {
  const cleaned = rawSpecs
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);

  if (cleaned.length === 0) {
    return fallbackRows.map((row) => ({ ...row }));
  }

  const rows: ProductSpecRow[] = cleaned.map((entry, idx) => {
    const colonIdx = entry.indexOf(':');
    if (colonIdx > 0 && colonIdx <= 34) {
      const label = entry.slice(0, colonIdx).trim();
      const value = entry.slice(colonIdx + 1).trim();
      if (label && value) {
        return { label, value };
      }
    }
    return {
      label: `Specification ${idx + 1}`,
      value: entry,
    };
  });

  // Ensure datasheet honesty note is visible if DB specs are sparse (< 3 rows)
  if (rows.length < 3) {
    const existingLabels = new Set(rows.map((r) => r.label.toLowerCase()));
    for (const fb of fallbackRows) {
      if (!existingLabels.has(fb.label.toLowerCase())) {
        rows.push({ ...fb });
        existingLabels.add(fb.label.toLowerCase());
      }
      if (rows.length >= 4) break;
    }
  }

  return rows;
}
