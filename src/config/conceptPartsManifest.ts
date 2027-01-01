export type ConceptPartCategory =
  | 'Microcontroller'
  | 'Sensor'
  | 'Motor'
  | 'Display'
  | 'Component'
  | 'Power & Relay'
  | 'Tool';

export interface ConceptPartEntry {
  slug: string;
  name: string;
  category: ConceptPartCategory;
  imageUrl: string;
  stock: 10;
  conceptImage: true;
}

export const CONCEPT_IMAGE_LABEL = 'Concept image — actual product photo coming soon';
export const CONCEPT_IMAGE_SHORT_LABEL = 'Concept image';

export const isConceptImageProduct = (
  product?: { conceptImage?: boolean; concept_image?: boolean } | null
): boolean => Boolean(product && (product.conceptImage === true || product.concept_image === true));

export const CONCEPT_PARTS_MANIFEST: readonly ConceptPartEntry[] = [
  { slug: 'arduino-nano-r3-ch340', name: 'Nano R3 CH340 Board', category: 'Microcontroller', imageUrl: '/assets/parts/arduino-nano-r3-ch340.svg', stock: 10, conceptImage: true },
  { slug: 'arduino-pro-mini', name: 'Pro Mini 5V/3.3V Board', category: 'Microcontroller', imageUrl: '/assets/parts/arduino-pro-mini.svg', stock: 10, conceptImage: true },
  { slug: 'esp8266-nodemcu', name: 'ESP8266 WiFi Dev Board', category: 'Microcontroller', imageUrl: '/assets/parts/esp8266-nodemcu.svg', stock: 10, conceptImage: true },
  { slug: 'esp32-cam', name: 'ESP32-CAM Vision Module', category: 'Microcontroller', imageUrl: '/assets/parts/esp32-cam.svg', stock: 10, conceptImage: true },
  { slug: 'raspberry-pi-pico', name: 'RP2040 Pico Dev Board', category: 'Microcontroller', imageUrl: '/assets/parts/raspberry-pi-pico.svg', stock: 10, conceptImage: true },
  { slug: 'atmega328p', name: 'ATmega328P DIP-28 IC', category: 'Component', imageUrl: '/assets/parts/atmega328p.svg', stock: 10, conceptImage: true },
  { slug: 'ch340-usb-ttl', name: 'CH340 USB-to-TTL Adapter', category: 'Microcontroller', imageUrl: '/assets/parts/ch340-usb-ttl.svg', stock: 10, conceptImage: true },
  { slug: 'stm32-blue-pill', name: 'STM32 ARM Dev Board', category: 'Microcontroller', imageUrl: '/assets/parts/stm32-blue-pill.svg', stock: 10, conceptImage: true },
  { slug: 'dht11-sensor', name: 'DHT11 Temp & Humidity', category: 'Sensor', imageUrl: '/assets/parts/dht11-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'dht22-sensor', name: 'DHT22 Precision Sensor', category: 'Sensor', imageUrl: '/assets/parts/dht22-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'hc-sr04-ultrasonic-sensor', name: 'HC-SR04 Ultrasonic Sensor', category: 'Sensor', imageUrl: '/assets/parts/hc-sr04-ultrasonic-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'pir-motion-sensor', name: 'PIR Motion Sensor', category: 'Sensor', imageUrl: '/assets/parts/pir-motion-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'mq2-gas-sensor', name: 'MQ-2 Gas & Smoke Sensor', category: 'Sensor', imageUrl: '/assets/parts/mq2-gas-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'mq135-air-quality-sensor', name: 'MQ-135 Air Quality Sensor', category: 'Sensor', imageUrl: '/assets/parts/mq135-air-quality-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'soil-moisture-sensor-module', name: 'Soil Moisture Sensor', category: 'Sensor', imageUrl: '/assets/parts/soil-moisture-sensor-module.svg', stock: 10, conceptImage: true },
  { slug: 'ldr-module', name: 'LDR Light Sensor Module', category: 'Sensor', imageUrl: '/assets/parts/ldr-module.svg', stock: 10, conceptImage: true },
  { slug: 'ir-obstacle-sensor', name: 'IR Obstacle Sensor', category: 'Sensor', imageUrl: '/assets/parts/ir-obstacle-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'bmp280-sensor', name: 'BMP280 Pressure Sensor', category: 'Sensor', imageUrl: '/assets/parts/bmp280-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'mpu6050-sensor', name: 'MPU6050 6-Axis IMU', category: 'Sensor', imageUrl: '/assets/parts/mpu6050-sensor.svg', stock: 10, conceptImage: true },
  { slug: 'rfid-rc522', name: 'RC522 RFID Reader Module', category: 'Sensor', imageUrl: '/assets/parts/rfid-rc522.svg', stock: 10, conceptImage: true },
  { slug: 'sg90-servo-motor', name: 'SG90 Micro Servo Motor', category: 'Motor', imageUrl: '/assets/parts/sg90-servo-motor.svg', stock: 10, conceptImage: true },
  { slug: 'mg996r-servo-motor', name: 'MG996R Metal Gear Servo', category: 'Motor', imageUrl: '/assets/parts/mg996r-servo-motor.svg', stock: 10, conceptImage: true },
  { slug: 'bo-dc-gear-motor', name: 'BO DC Gear Motor', category: 'Motor', imageUrl: '/assets/parts/bo-dc-gear-motor.svg', stock: 10, conceptImage: true },
  { slug: 'l298n-motor-driver', name: 'L298N Dual H-Bridge', category: 'Motor', imageUrl: '/assets/parts/l298n-motor-driver.svg', stock: 10, conceptImage: true },
  { slug: 'l293d-motor-module', name: 'L293D Motor Driver Module', category: 'Motor', imageUrl: '/assets/parts/l293d-motor-module.svg', stock: 10, conceptImage: true },
  { slug: '28byj48-stepper-uln2003', name: '28BYJ-48 Stepper + ULN2003', category: 'Motor', imageUrl: '/assets/parts/28byj48-stepper-uln2003.svg', stock: 10, conceptImage: true },
  { slug: 'ssd1306-oled-display', name: '0.96" SSD1306 OLED', category: 'Display', imageUrl: '/assets/parts/ssd1306-oled-display.svg', stock: 10, conceptImage: true },
  { slug: 'lcd-16x2-i2c', name: '16×2 LCD with I2C', category: 'Display', imageUrl: '/assets/parts/lcd-16x2-i2c.svg', stock: 10, conceptImage: true },
  { slug: '7-segment-module', name: '4-Digit 7-Segment Module', category: 'Display', imageUrl: '/assets/parts/7-segment-module.svg', stock: 10, conceptImage: true },
  { slug: 'active-buzzer', name: '5V Active Buzzer Module', category: 'Component', imageUrl: '/assets/parts/active-buzzer.svg', stock: 10, conceptImage: true },
  { slug: 'rgb-led-module', name: 'RGB LED Module', category: 'Component', imageUrl: '/assets/parts/rgb-led-module.svg', stock: 10, conceptImage: true },
  { slug: 'mb102-breadboard', name: 'MB102 830-Pt Breadboard', category: 'Component', imageUrl: '/assets/parts/mb102-breadboard.svg', stock: 10, conceptImage: true },
  { slug: 'jumper-wires-40pc', name: 'Jumper Wires (40-pc)', category: 'Component', imageUrl: '/assets/parts/jumper-wires-40pc.svg', stock: 10, conceptImage: true },
  { slug: 'resistor-kit', name: 'Assorted Resistor Kit', category: 'Component', imageUrl: '/assets/parts/resistor-kit.svg', stock: 10, conceptImage: true },
  { slug: 'led-kit', name: 'Assorted 5mm LED Kit', category: 'Component', imageUrl: '/assets/parts/led-kit.svg', stock: 10, conceptImage: true },
  { slug: 'push-button-kit', name: 'Tactile Push Button Kit', category: 'Component', imageUrl: '/assets/parts/push-button-kit.svg', stock: 10, conceptImage: true },
  { slug: 'relay-module-1ch-5v', name: '1-Ch 5V Relay Module', category: 'Power & Relay', imageUrl: '/assets/parts/relay-module-1ch-5v.svg', stock: 10, conceptImage: true },
  { slug: 'lm2596-buck-converter', name: 'LM2596 Buck Converter', category: 'Power & Relay', imageUrl: '/assets/parts/lm2596-buck-converter.svg', stock: 10, conceptImage: true },
  { slug: '18650-battery-holder', name: '18650 Battery Holder', category: 'Power & Relay', imageUrl: '/assets/parts/18650-battery-holder.svg', stock: 10, conceptImage: true },
  { slug: 'digital-multimeter', name: 'Compact Digital Multimeter', category: 'Tool', imageUrl: '/assets/parts/digital-multimeter.svg', stock: 10, conceptImage: true },
] as const;

export const getConceptPartBySlug = (slug: string): ConceptPartEntry | undefined => {
  const normalized = slug.trim().toLowerCase();
  return CONCEPT_PARTS_MANIFEST.find((entry) => entry.slug === normalized);
};
