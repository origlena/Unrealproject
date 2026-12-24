import { storeGet, storeSet } from '../lib/supabaseStore';
import {
  Project,
  DigitalLabSession,
  LabCircuitNode,
  LabCircuitWire,
  LabComponentSpec,
  CircuitValidationResult,
  CircuitValidationIssue,
  CircuitRuleResult,
  CodeValidationResult,
  CircuitCodeCorrelation,
  LabEvidenceSnapshot,
  StudentObservation,
  CodeLanguage,
  DeclaredPinUsage,
  PinCorrelationMatch,
  ValidationStatus,
} from '../types';

const LAB_SESSIONS_COLLECTION = 'digital_lab_sessions';
const LAB_EVIDENCE_COLLECTION = 'lab_evidence';

export const STANDARD_STEM_COMPONENTS: LabComponentSpec[] = [
  {
    id: 'mcu-arduino-uno',
    name: 'Arduino Uno R3 (ATmega328P)',
    category: 'mcu',
    operatingVoltage: '5.0V DC (USB or 7-12V DC VIN Jack)',
    recommendedVoltage: '5.0V Logic',
    maxCurrentDraw: '200mA overall (40mA per I/O pin)',
    description: 'Industry-standard 8-bit AVR microcontroller with 14 digital I/O pins (6 PWM), 6 analog inputs, and 16 MHz ceramic resonator.',
    pins: [
      { id: 'pin-5v', name: '5V', type: 'power_vcc', voltageRating: '5.0V', description: 'Regulated 5V output power rail' },
      { id: 'pin-3v3', name: '3.3V', type: 'power_vcc', voltageRating: '3.3V', description: 'Regulated 3.3V output rail (max 50mA)' },
      { id: 'pin-gnd1', name: 'GND 1', type: 'ground', voltageRating: '0V', description: 'System common ground reference' },
      { id: 'pin-gnd2', name: 'GND 2', type: 'ground', voltageRating: '0V', description: 'Power header common ground' },
      { id: 'pin-vin', name: 'VIN', type: 'power_vcc', voltageRating: '7-12V', description: 'Unregulated DC power input from external supply' },
      { id: 'pin-d2', name: 'D2', type: 'digital_io', voltageRating: '5V', description: 'Digital I/O (External Interrupt 0)' },
      { id: 'pin-d3', name: 'D3 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit timer output & Interrupt 1' },
      { id: 'pin-d4', name: 'D4', type: 'digital_io', voltageRating: '5V', description: 'Digital general-purpose I/O' },
      { id: 'pin-d5', name: 'D5 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit timer output' },
      { id: 'pin-d6', name: 'D6 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit timer output' },
      { id: 'pin-d7', name: 'D7', type: 'digital_io', voltageRating: '5V', description: 'Digital general-purpose I/O' },
      { id: 'pin-d8', name: 'D8', type: 'digital_io', voltageRating: '5V', description: 'Digital general-purpose I/O' },
      { id: 'pin-d9', name: 'D9 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit timer output' },
      { id: 'pin-d10', name: 'D10 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit timer output (SPI SS)' },
      { id: 'pin-d11', name: 'D11 (PWM)', type: 'pwm_out', voltageRating: '5V', isPWM: true, description: 'PWM 8-bit output (SPI MOSI)' },
      { id: 'pin-d12', name: 'D12', type: 'digital_io', voltageRating: '5V', description: 'Digital I/O (SPI MISO)' },
      { id: 'pin-d13', name: 'D13', type: 'digital_io', voltageRating: '5V', description: 'Digital I/O with onboard surface LED' },
      { id: 'pin-a0', name: 'A0', type: 'analog_in', voltageRating: '0-5V', description: '10-bit Analog to Digital input channel 0' },
      { id: 'pin-a1', name: 'A1', type: 'analog_in', voltageRating: '0-5V', description: '10-bit Analog to Digital input channel 1' },
      { id: 'pin-a4', name: 'A4 (SDA)', type: 'i2c_sda', voltageRating: '5V', description: 'I2C Serial Data Bus line' },
      { id: 'pin-a5', name: 'A5 (SCL)', type: 'i2c_scl', voltageRating: '5V', description: 'I2C Serial Clock Bus line' },
    ],
    failureModes: [
      'Drawing more than 40mA from an individual pin can burn the internal output FETs.',
      'Feeding >5.5V into digital or analog pins permanently damages the ATmega328P core.',
      'Connecting 5V directly to GND without resistance triggers USB port overcurrent shutdown.',
    ],
    tips: [
      'Always disconnect USB/power cable before modifying breadboard connections.',
      'Verify that all sensors share GND with the Arduino GND pin.',
    ],
  },
  {
    id: 'sensor-ultrasonic-hcsr04',
    name: 'Ultrasonic Distance Sensor (HC-SR04)',
    category: 'sensor',
    operatingVoltage: '5.0V DC',
    recommendedVoltage: '5.0V DC',
    maxCurrentDraw: '15mA',
    description: 'Acoustic non-contact distance transducer measuring 2cm to 400cm with 3mm precision using 40kHz ultrasound pulses.',
    pins: [
      { id: 'pin-vcc', name: 'VCC', type: 'power_vcc', voltageRating: '5.0V', description: 'Positive power supply pin' },
      { id: 'pin-trig', name: 'TRIG', type: 'digital_io', voltageRating: '5.0V', description: '10-microsecond trigger input pulse' },
      { id: 'pin-echo', name: 'ECHO', type: 'digital_io', voltageRating: '5.0V', description: 'Output pulse width proportional to distance' },
      { id: 'pin-gnd', name: 'GND', type: 'ground', voltageRating: '0V', description: 'Common system ground' },
    ],
    failureModes: [
      'Swapping VCC and GND causes rapid module overheating and transducer failure.',
      'Measuring soft or angled surfaces produces acoustic deflection resulting in 0 or max timeout.',
      'Floating Echo pin causes pulseIn() function to hang the main microcontroller loop.',
    ],
    tips: [
      'Use 10 microsecond HIGH pulse on TRIG to initiate measurement.',
      'Calculate distance in cm = pulse duration (µs) * 0.0343 / 2.',
    ],
  },
  {
    id: 'actuator-servo-sg90',
    name: 'SG90 9g Micro Servo Motor',
    category: 'actuator',
    operatingVoltage: '4.8V - 6.0V DC',
    recommendedVoltage: '5.0V DC',
    maxCurrentDraw: '550mA (Stall current)',
    description: 'Precision 180-degree positional servo motor with nylon gears and internal potentiometer feedback control.',
    pins: [
      { id: 'pin-vcc', name: 'VCC (Red)', type: 'power_vcc', voltageRating: '4.8V-6V', description: 'Motor drive power' },
      { id: 'pin-gnd', name: 'GND (Brown)', type: 'ground', voltageRating: '0V', description: 'Motor ground reference' },
      { id: 'pin-sig', name: 'PWM (Orange)', type: 'pwm_out', voltageRating: '5.0V', isPWM: true, description: '50Hz PWM control pulse (1ms to 2ms)' },
    ],
    failureModes: [
      'Powering servo directly from Arduino 5V pin during high mechanical load causes MCU brown-out reset.',
      'Forcing horn past mechanical 0° or 180° endstops strips nylon gear teeth.',
    ],
    tips: [
      'For multiple servos, use an external 5V power supply and bridge grounds together.',
      'Signal pulse: 1.0ms = 0°, 1.5ms = 90°, 2.0ms = 180° at 50Hz.',
    ],
  },
  {
    id: 'driver-l298n',
    name: 'Dual H-Bridge Motor Driver (L298N)',
    category: 'actuator',
    operatingVoltage: '5V Logic / 7V - 35V Motor Drive',
    recommendedVoltage: '7.4V - 12V DC',
    maxCurrentDraw: '2A per channel peak',
    description: 'High-current dual H-bridge motor driver module capable of driving two bidirectional DC motors or one stepper motor.',
    pins: [
      { id: 'pin-12v', name: '12V (VMS)', type: 'power_vcc', voltageRating: '7V-35V', description: 'High-power motor supply terminal' },
      { id: 'pin-gnd', name: 'GND', type: 'ground', voltageRating: '0V', description: 'Common system ground terminal' },
      { id: 'pin-5v', name: '5V (Logic)', type: 'power_vcc', voltageRating: '5.0V', description: '5V logic power or internal 78M05 output' },
      { id: 'pin-ena', name: 'ENA (Speed A)', type: 'pwm_out', voltageRating: '5.0V', isPWM: true, description: 'Motor A PWM speed enable' },
      { id: 'pin-in1', name: 'IN1', type: 'digital_io', voltageRating: '5.0V', description: 'Motor A direction logic pin 1' },
      { id: 'pin-in2', name: 'IN2', type: 'digital_io', voltageRating: '5.0V', description: 'Motor A direction logic pin 2' },
      { id: 'pin-in3', name: 'IN3', type: 'digital_io', voltageRating: '5.0V', description: 'Motor B direction logic pin 3' },
      { id: 'pin-in4', name: 'IN4', type: 'digital_io', voltageRating: '5.0V', description: 'Motor B direction logic pin 4' },
      { id: 'pin-enb', name: 'ENB (Speed B)', type: 'pwm_out', voltageRating: '5.0V', isPWM: true, description: 'Motor B PWM speed enable' },
    ],
    failureModes: [
      'Missing ground wire between L298N and Arduino produces erratic motor stuttering.',
      'Shorting motor output terminals OUT1/OUT2 destroys internal power transistors.',
    ],
    tips: [
      'Remove 5V regulator jumper if motor supply exceeds 12V.',
      'Always share common GND with the microcontroller.',
    ],
  },
  {
    id: 'actuator-tt-motor',
    name: 'TT Geared DC Motor & Wheel',
    category: 'actuator',
    operatingVoltage: '3V - 6V DC',
    recommendedVoltage: '6V DC',
    maxCurrentDraw: '250mA (800mA stall)',
    description: '1:48 reduction spur gearbox DC motor designed for robotic smart car propulsion.',
    pins: [
      { id: 'pin-mot-pos', name: 'Terminal +', type: 'power_vcc', voltageRating: '3-6V', description: 'Motor coil polarity A' },
      { id: 'pin-mot-neg', name: 'Terminal -', type: 'ground', voltageRating: '0V', description: 'Motor coil polarity B' },
    ],
    failureModes: [
      'Connecting directly to Arduino I/O pin will instantly destroy the microcontroller pin.',
      'Reverse polarity simply inverts rotation direction; does not damage DC coil.',
    ],
    tips: [
      'Always connect through an H-bridge driver or MOSFET transistor switch.',
      'Solder 100nF ceramic capacitor across terminals to suppress inductive noise.',
    ],
  },
  {
    id: 'passive-active-buzzer',
    name: 'Active Piezo Acoustic Buzzer',
    category: 'actuator',
    operatingVoltage: '3.3V - 5.0V DC',
    recommendedVoltage: '5.0V DC',
    maxCurrentDraw: '30mA',
    description: 'Acoustic warning transducer with internal oscillating circuit producing continuous 2.5kHz audio alert tone when powered.',
    pins: [
      { id: 'pin-buz-pos', name: 'VCC (+)', type: 'digital_io', voltageRating: '5V', description: 'Positive logic signal or supply pin' },
      { id: 'pin-buz-neg', name: 'GND (-)', type: 'ground', voltageRating: '0V', description: 'Ground return pin' },
    ],
    failureModes: [
      'Connecting in reverse polarity prevents buzzer from sounding.',
      'Continuous high-volume buzzer operation can draw excessive current on weak batteries.',
    ],
    tips: [
      'Drive directly with digitalWrite(BUZZER_PIN, HIGH) for continuous tone.',
    ],
  },
  {
    id: 'sensor-potentiometer-10k',
    name: '10k Ohm Rotary Potentiometer',
    category: 'sensor',
    operatingVoltage: '0V - 5.0V DC',
    recommendedVoltage: '5.0V DC Rail',
    maxCurrentDraw: '0.5mA',
    description: '3-terminal variable voltage divider producing smooth analog voltage signal for calibration, angle, or speed throttling.',
    pins: [
      { id: 'pin-pot-vcc', name: 'Terminal 1 (VCC)', type: 'power_vcc', voltageRating: '5V', description: 'Positive power supply terminal' },
      { id: 'pin-pot-sig', name: 'Wiper (Signal)', type: 'analog_in', voltageRating: '0-5V', description: 'Variable output analog voltage' },
      { id: 'pin-pot-gnd', name: 'Terminal 3 (GND)', type: 'ground', voltageRating: '0V', description: 'Ground reference terminal' },
    ],
    failureModes: [
      'Connecting wiper directly to 5V and GND creates zero-ohm direct short when rotated to endstop.',
    ],
    tips: [
      'Wiper goes to Arduino Analog Input (A0-A5). Terminal 1 goes to 5V and Terminal 3 goes to GND.',
    ],
  },
  {
    id: 'sensor-dht11',
    name: 'DHT11 Humidity & Temperature Sensor',
    category: 'sensor',
    operatingVoltage: '3.3V - 5.5V DC',
    recommendedVoltage: '5.0V DC',
    maxCurrentDraw: '2.5mA',
    description: 'Calibrated digital sensor measuring 20-90% relative humidity and 0-50°C ambient temperature with single-wire digital protocol.',
    pins: [
      { id: 'pin-dht-vcc', name: 'VCC', type: 'power_vcc', voltageRating: '3.3-5V', description: 'Power supply pin' },
      { id: 'pin-dht-data', name: 'DATA', type: 'digital_io', voltageRating: '5V', description: 'Single-wire bidirectional serial bus' },
      { id: 'pin-dht-gnd', name: 'GND', type: 'ground', voltageRating: '0V', description: 'Common ground reference' },
    ],
    failureModes: [
      'Sampling sensor faster than once every 2 seconds returns checksum error or stale values.',
    ],
    tips: [
      'Requires a 4.7k - 10k pull-up resistor between VCC and DATA lines (often built into 3-pin breakout modules).',
    ],
  },
  {
    id: 'display-oled-i2c',
    name: '0.96 inch I2C OLED Display (128x64)',
    category: 'display',
    operatingVoltage: '3.3V - 5.0V DC',
    recommendedVoltage: '3.3V / 5.0V Logic',
    maxCurrentDraw: '20mA (All pixels on)',
    description: 'Monochrome blue/white graphic display module utilizing SSD1306 controller via 2-wire I2C communication interface.',
    pins: [
      { id: 'pin-oled-gnd', name: 'GND', type: 'ground', voltageRating: '0V', description: 'System common ground' },
      { id: 'pin-oled-vcc', name: 'VCC', type: 'power_vcc', voltageRating: '3.3-5V', description: 'Power supply pin' },
      { id: 'pin-oled-scl', name: 'SCL', type: 'i2c_scl', voltageRating: '5V', description: 'I2C clock line (A5 on Uno)' },
      { id: 'pin-oled-sda', name: 'SDA', type: 'i2c_sda', voltageRating: '5V', description: 'I2C data line (A4 on Uno)' },
    ],
    failureModes: [
      'Swapping SCL and SDA results in I2C NACK error and blank screen.',
      'Some modules have GND on Pin 1 and VCC on Pin 2; verify silk-screen print carefully before powering.',
    ],
    tips: [
      'Default I2C address is usually 0x3C (or 0x3D).',
      'Connect SCL to Arduino A5 and SDA to Arduino A4.',
    ],
  },
  {
    id: 'power-battery-pack',
    name: '2x 18650 Battery Pack / 9V Clip',
    category: 'power',
    operatingVoltage: '7.4V - 9.0V DC',
    recommendedVoltage: '7.4V DC Nominal',
    maxCurrentDraw: 'Up to 3A discharge rate',
    description: 'Portable DC power pack with integrated slide on/off switch and standard 2.1mm DC barrel connector / jumper breakout.',
    pins: [
      { id: 'pin-bat-pos', name: 'VCC (+ Red)', type: 'power_vcc', voltageRating: '7.4V-9V', description: 'Positive DC output terminal' },
      { id: 'pin-bat-neg', name: 'GND (- Black)', type: 'ground', voltageRating: '0V', description: 'Negative ground reference terminal' },
    ],
    failureModes: [
      'Direct short between positive and negative battery terminals causes thermal runaway or melting plastic.',
      'Reversed polarity destroys motor driver and microcontroller voltage regulators.',
    ],
    tips: [
      'Turn OFF switch before inserting batteries or modifying circuit wiring.',
      'Ensure battery GND connects directly to the system common ground rail.',
    ],
  },
  {
    id: 'passive-pushbutton',
    name: 'Tactile Momentary Pushbutton',
    category: 'passive',
    operatingVoltage: '0V - 5V DC',
    recommendedVoltage: '5.0V Logic',
    maxCurrentDraw: '50mA max switch rating',
    description: '4-pin momentary contact switch for user input triggers, obstacle bumpers, or mode toggles.',
    pins: [
      { id: 'pin-btn-1', name: 'Contact A', type: 'digital_io', voltageRating: '5V', description: 'Switch contact terminal 1' },
      { id: 'pin-btn-2', name: 'Contact B (GND/VCC)', type: 'ground', voltageRating: '0V', description: 'Switch contact terminal 2' },
    ],
    failureModes: [
      'Floating input without pull-up/pull-down resistor produces erratic random triggers from static noise.',
    ],
    tips: [
      'Use Arduino INPUT_PULLUP in code so button connects between digital pin and GND without needing external resistors.',
    ],
  },
  {
    id: 'passive-led-5mm',
    name: '5mm Status LED with 220Ω Resistor',
    category: 'passive',
    operatingVoltage: '2.0V - 3.2V Forward Voltage',
    recommendedVoltage: '5V via Current Limiting Resistor',
    maxCurrentDraw: '20mA',
    description: 'Solid-state light emitting diode indicator with built-in series current-limiting resistor for visual output signaling.',
    pins: [
      { id: 'pin-led-anode', name: 'Anode (+)', type: 'digital_io', voltageRating: '5V', description: 'Long lead positive signal input' },
      { id: 'pin-led-cathode', name: 'Cathode (-)', type: 'ground', voltageRating: '0V', description: 'Short lead ground return' },
    ],
    failureModes: [
      'Connecting LED directly across 5V and GND without a resistor instantly burns the LED semiconductor die.',
    ],
    tips: [
      'Anode connects to Arduino digital pin, Cathode connects to GND.',
    ],
  },
];

class DigitalLabService {
  /**
   * Retrieves full specification for a component
   */
  getComponentSpec(componentId: string): LabComponentSpec | undefined {
    return STANDARD_STEM_COMPONENTS.find((c) => c.id === componentId);
  }

  /**
   * Initializes a brand-new or default Digital Lab session for a project
   */
  createInitialSession(project: Project, userId: string): DigitalLabSession {
    const nodes: LabCircuitNode[] = [];
    const wires: LabCircuitWire[] = [];

    // 1. Add Microcontroller Board Node
    const mcuSpec = project.specifications?.find((s) => s.label.toLowerCase().includes('microcontroller'))?.value || '';
    const isESP32 = mcuSpec.toLowerCase().includes('esp32');
    const primaryMcuId = 'mcu-arduino-uno';
    const mcuBase = STANDARD_STEM_COMPONENTS.find((c) => c.id === primaryMcuId)!;

    nodes.push({
      id: 'node-mcu-primary',
      componentId: primaryMcuId,
      name: isESP32 ? 'ESP32 Microcontroller Node' : 'Arduino Uno R3 (ATmega328P)',
      category: 'mcu',
      x: 100,
      y: 120,
      pins: [...mcuBase.pins],
      operatingVoltage: '5.0V DC',
    });

    // 2. Identify required components from project
    const rawReq = project.requiredComponents || [];
    let yOffset = 70;

    rawReq.forEach((comp, idx) => {
      const lower = comp.name.toLowerCase();
      let matchedSpec: LabComponentSpec | undefined;

      if (lower.includes('ultrasonic') || lower.includes('sr04') || lower.includes('distance')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'sensor-ultrasonic-hcsr04');
      } else if (lower.includes('servo') || lower.includes('sg90')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'actuator-servo-sg90');
      } else if (lower.includes('l298n') || lower.includes('driver') || lower.includes('h-bridge')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'driver-l298n');
      } else if (lower.includes('motor') || lower.includes('gear')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'actuator-tt-motor');
      } else if (lower.includes('buzzer')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'passive-active-buzzer');
      } else if (lower.includes('potentiometer') || lower.includes('rotary')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'sensor-potentiometer-10k');
      } else if (lower.includes('oled') || lower.includes('display')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'display-oled-i2c');
      } else if (lower.includes('battery') || lower.includes('power')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'power-battery-pack');
      } else if (lower.includes('button') || lower.includes('switch')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'passive-pushbutton');
      } else if (lower.includes('led')) {
        matchedSpec = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'passive-led-5mm');
      }

      if (matchedSpec) {
        const nodeId = `node-${matchedSpec.id}-${idx}`;
        nodes.push({
          id: nodeId,
          componentId: matchedSpec.id,
          name: comp.name,
          category: matchedSpec.category,
          x: 480,
          y: yOffset,
          pins: [...matchedSpec.pins],
          operatingVoltage: matchedSpec.operatingVoltage,
        });
        yOffset += 110;
      }
    });

    // If no peripheral was matched, add Ultrasonic Sensor and Battery Pack as safe defaults
    if (nodes.length <= 1) {
      const ultrasonic = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'sensor-ultrasonic-hcsr04')!;
      const battery = STANDARD_STEM_COMPONENTS.find((c) => c.id === 'power-battery-pack')!;
      nodes.push({
        id: 'node-sensor-ultrasonic-0',
        componentId: ultrasonic.id,
        name: ultrasonic.name,
        category: ultrasonic.category,
        x: 480,
        y: 80,
        pins: [...ultrasonic.pins],
        operatingVoltage: ultrasonic.operatingVoltage,
      });
      nodes.push({
        id: 'node-power-battery-1',
        componentId: battery.id,
        name: battery.name,
        category: battery.category,
        x: 480,
        y: 220,
        pins: [...battery.pins],
        operatingVoltage: battery.operatingVoltage,
      });
    }

    // 3. Create default wires based on standard pin mappings
    // Common Ground Wire
    const mcuNode = nodes.find((n) => n.category === 'mcu')!;
    const peripheralNodes = nodes.filter((n) => n.id !== mcuNode.id);

    peripheralNodes.forEach((pNode, pIdx) => {
      // Find power & ground pins
      const vccPin = pNode.pins.find((p) => p.type === 'power_vcc');
      const gndPin = pNode.pins.find((p) => p.type === 'ground');
      const mcu5v = mcuNode.pins.find((p) => p.id === 'pin-5v');
      const mcuGnd = mcuNode.pins.find((p) => p.id === 'pin-gnd1');

      if (vccPin && mcu5v) {
        wires.push({
          id: `wire-pwr-${pIdx}`,
          fromNodeId: mcuNode.id,
          fromPinId: mcu5v.id,
          toNodeId: pNode.id,
          toPinId: vccPin.id,
          wireColor: '#ef4444', // Red
          signalType: 'Regulated Logic Power (5V DC)',
          voltage: '5.0V',
          notes: 'Standard 5V VCC power rail',
        });
      }

      if (gndPin && mcuGnd) {
        wires.push({
          id: `wire-gnd-${pIdx}`,
          fromNodeId: mcuNode.id,
          fromPinId: mcuGnd.id,
          toNodeId: pNode.id,
          toPinId: gndPin.id,
          wireColor: '#1c1917', // Black
          signalType: 'Common Ground (GND)',
          voltage: '0.0V',
          notes: 'Common system return reference',
        });
      }

      // Signal pins
      if (pNode.componentId === 'sensor-ultrasonic-hcsr04') {
        const trig = pNode.pins.find((p) => p.id === 'pin-trig');
        const echo = pNode.pins.find((p) => p.id === 'pin-echo');
        const d11 = mcuNode.pins.find((p) => p.id === 'pin-d11');
        const d12 = mcuNode.pins.find((p) => p.id === 'pin-d12');

        if (trig && d11) {
          wires.push({
            id: `wire-trig-${pIdx}`,
            fromNodeId: mcuNode.id,
            fromPinId: d11.id,
            toNodeId: pNode.id,
            toPinId: trig.id,
            wireColor: '#10b981', // Emerald
            signalType: 'Ultrasonic Trigger Pulse (OUTPUT)',
            voltage: '5.0V Pulse',
            notes: '10 microsecond trigger pulse',
          });
        }
        if (echo && d12) {
          wires.push({
            id: `wire-echo-${pIdx}`,
            fromNodeId: mcuNode.id,
            fromPinId: d12.id,
            toNodeId: pNode.id,
            toPinId: echo.id,
            wireColor: '#3b82f6', // Blue
            signalType: 'Echo Return Width (INPUT)',
            voltage: '5.0V Logic',
            notes: 'Time of flight measurement',
          });
        }
      }
    });

    // Starter code
    const initialCode = project.code?.code ||
      `// CRAFTOLEARN DIGITAL STEM LAB FIRMWARE
// Project: ${project.title}
// Microcontroller: Arduino Uno (ATmega328P)

#define PIN_TRIG 11
#define PIN_ECHO 12
#define DISTANCE_THRESHOLD_CM 20

long durationMicros = 0;
int distanceCm = 0;

void setup() {
  Serial.begin(9600);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  Serial.println(F("[STEM LAB]: Firmware Initialized. Sensor Active."));
}

long measureDistance() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  
  durationMicros = pulseIn(PIN_ECHO, HIGH, 30000);
  if (durationMicros == 0) return 400; // Safe ceiling
  return durationMicros * 0.0343 / 2;
}

void loop() {
  distanceCm = measureDistance();
  
  Serial.print(F("Obstacle Distance: "));
  Serial.print(distanceCm);
  Serial.println(F(" cm"));
  
  if (distanceCm < DISTANCE_THRESHOLD_CM) {
    Serial.println(F(">> ALERT: Proximity Trigger Active!"));
  }
  
  delay(100);
}`;

    const validation = this.validateCircuit(nodes, wires);
    const codeVal = this.validateCode(initialCode, 'cpp');
    const correlation = this.correlateCircuitAndCode(nodes, wires, codeVal);

    return {
      id: `lab-${userId}-${project.id}`,
      userId,
      projectId: project.id,
      projectSlug: project.slug,
      circuitNodes: nodes,
      circuitWires: wires,
      circuitValidation: validation,
      code: initialCode,
      codeLanguage: 'cpp',
      codeValidation: codeVal,
      correlation,
      observations: [],
      milestones: {
        circuitBuilt: nodes.length > 1 && wires.length > 0,
        circuitVerified: validation.overallStatus === 'PASS',
        codeValidated: codeVal.isValid,
        circuitCodeCorrelated: correlation.overallStatus === 'PASS',
        experimentsExecuted: false,
        observationsLogged: false,
        evidenceCompiled: false,
      },
      lastActiveTab: 'circuit',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Deterministic Physical Electrical Circuit Validation Engine
   * Evaluates electrical rules. If information is uncertain, marks 'UNKNOWN'.
   */
  validateCircuit(nodes: LabCircuitNode[], wires: LabCircuitWire[]): CircuitValidationResult {
    const issues: CircuitValidationIssue[] = [];
    const rules: CircuitRuleResult[] = [];

    const mcuNode = nodes.find((n) => n.category === 'mcu');
    const peripheralNodes = nodes.filter((n) => n.category !== 'mcu');

    let hasCommonGround = false;
    let hasPowerRail = false;
    let shortCircuitDetected = false;
    let floatingSensorsCount = 0;

    // Rule 1: Microcontroller Core Check
    if (!mcuNode) {
      rules.push({
        ruleId: 'rule-mcu-presence',
        name: 'Microcontroller Processing Unit Present',
        status: 'FAIL',
        description: 'No programmable microcontroller was detected in the workspace.',
      });
      issues.push({
        type: 'error',
        title: 'Missing Microcontroller Board',
        message: 'Add an Arduino Uno or compatible controller to serve as the master I/O platform.',
        fixSuggestion: 'Place an Arduino Uno R3 board on the canvas from the component palette.',
      });
    } else {
      rules.push({
        ruleId: 'rule-mcu-presence',
        name: 'Microcontroller Processing Unit Present',
        status: 'PASS',
        description: `Active controller board detected: ${mcuNode.name}.`,
      });
    }

    // Rule 2: Short Circuit Detection (Direct VCC to GND wire)
    for (const wire of wires) {
      const fromNode = nodes.find((n) => n.id === wire.fromNodeId);
      const toNode = nodes.find((n) => n.id === wire.toNodeId);

      if (fromNode && toNode) {
        const fromPin = fromNode.pins.find((p) => p.id === wire.fromPinId);
        const toPin = toNode.pins.find((p) => p.id === wire.toPinId);

        if (fromPin && toPin) {
          const isFromVcc = fromPin.type === 'power_vcc';
          const isFromGnd = fromPin.type === 'ground';
          const isToVcc = toPin.type === 'power_vcc';
          const isToGnd = toPin.type === 'ground';

          // Direct dead-short between power rail and ground
          if ((isFromVcc && isToGnd) || (isFromGnd && isToVcc)) {
            shortCircuitDetected = true;
            issues.push({
              type: 'error',
              title: 'Critical Short Circuit Detected',
              message: `A direct wire connects ${fromNode.name} (${fromPin.name}) directly to ${toNode.name} (${toPin.name}) without a resistive load!`,
              affectedNodes: [fromNode.id, toNode.id],
              affectedPins: [fromPin.id, toPin.id],
              fixSuggestion: 'Immediately disconnect this wire to prevent thermal damage to your power supply or USB port.',
            });
          }
        }
      }
    }

    rules.push({
      ruleId: 'rule-short-circuit',
      name: 'Power Rail Short Circuit Immunity',
      status: shortCircuitDetected ? 'FAIL' : 'PASS',
      description: shortCircuitDetected
        ? 'Direct short circuit detected between VCC and GND!'
        : 'No direct short circuits detected across power and ground paths.',
    });

    // Rule 3: Common Ground Reference
    if (mcuNode && peripheralNodes.length > 0) {
      let gndConnectedPeripherals = 0;
      peripheralNodes.forEach((pNode) => {
        const hasGnd = wires.some((w) => {
          const isConnected =
            (w.fromNodeId === pNode.id && w.toNodeId === mcuNode.id) ||
            (w.toNodeId === pNode.id && w.fromNodeId === mcuNode.id);
          if (!isConnected) return false;
          const pPinId = w.fromNodeId === pNode.id ? w.fromPinId : w.toPinId;
          const pin = pNode.pins.find((p) => p.id === pPinId);
          return pin?.type === 'ground';
        });

        if (hasGnd) gndConnectedPeripherals++;
      });

      hasCommonGround = gndConnectedPeripherals === peripheralNodes.length;

      if (!hasCommonGround) {
        issues.push({
          type: 'warning',
          title: 'Unshared Common Ground (GND)',
          message: `${peripheralNodes.length - gndConnectedPeripherals} peripheral module(s) do not share an uninterrupted ground reference with the microcontroller.`,
          fixSuggestion: 'Run a ground jumper wire from MCU GND to every module GND terminal.',
        });
      }

      rules.push({
        ruleId: 'rule-common-ground',
        name: 'System-Wide Common Ground Reference',
        status: hasCommonGround ? 'PASS' : peripheralNodes.length === 0 ? 'UNKNOWN' : 'FAIL',
        description: hasCommonGround
          ? 'All hardware modules share an uninterrupted 0V return reference.'
          : 'Floating ground detected; circuits cannot establish a valid logic voltage reference without shared GND.',
      });
    } else {
      rules.push({
        ruleId: 'rule-common-ground',
        name: 'System-Wide Common Ground Reference',
        status: 'UNKNOWN',
        description: 'Insufficient components to determine ground continuity.',
      });
    }

    // Rule 4: Logic Power Supply Rails
    if (mcuNode && peripheralNodes.length > 0) {
      let pwrConnectedPeripherals = 0;
      peripheralNodes.forEach((pNode) => {
        const hasPwr = wires.some((w) => {
          const isConnected =
            (w.fromNodeId === pNode.id && w.toNodeId === mcuNode.id) ||
            (w.toNodeId === pNode.id && w.fromNodeId === mcuNode.id);
          if (!isConnected) return false;
          const pPinId = w.fromNodeId === pNode.id ? w.fromPinId : w.toPinId;
          const pin = pNode.pins.find((p) => p.id === pPinId);
          return pin?.type === 'power_vcc';
        });

        if (hasPwr) pwrConnectedPeripherals++;
      });

      hasPowerRail = pwrConnectedPeripherals > 0;

      if (pwrConnectedPeripherals < peripheralNodes.length) {
        issues.push({
          type: 'warning',
          title: 'Unpowered Active Hardware Nodes',
          message: `${peripheralNodes.length - pwrConnectedPeripherals} module(s) lack a direct VCC power connection.`,
          fixSuggestion: 'Route 5V or 3.3V from the microcontroller power header to module VCC pins.',
        });
      }

      rules.push({
        ruleId: 'rule-power-rails',
        name: 'Regulated Logic Power Distribution',
        status: hasPowerRail ? 'PASS' : 'FAIL',
        description: hasPowerRail
          ? 'Supply voltage routing verified for active semiconductor modules.'
          : 'No modules have verified connection to positive voltage rails.',
      });
    }

    // Rule 5: Signal Line Continuity
    peripheralNodes.forEach((pNode) => {
      const signalPins = pNode.pins.filter((p) => p.type !== 'power_vcc' && p.type !== 'ground');
      signalPins.forEach((sPin) => {
        const isWired = wires.some(
          (w) =>
            (w.fromNodeId === pNode.id && w.fromPinId === sPin.id) ||
            (w.toNodeId === pNode.id && w.toPinId === sPin.id)
        );
        if (!isWired) {
          floatingSensorsCount++;
          issues.push({
            type: 'info',
            title: `Unconnected Signal Line: ${pNode.name} [${sPin.name}]`,
            message: `The signal pin ${sPin.name} (${sPin.type}) is currently open-circuit.`,
            affectedNodes: [pNode.id],
            affectedPins: [sPin.id],
            fixSuggestion: `Connect ${sPin.name} to a compatible digital/analog pin on the microcontroller.`,
          });
        }
      });
    });

    rules.push({
      ruleId: 'rule-signal-continuity',
      name: 'Transducer Signal Routing Completeness',
      status: floatingSensorsCount === 0 ? 'PASS' : floatingSensorsCount < 3 ? 'UNKNOWN' : 'FAIL',
      description:
        floatingSensorsCount === 0
          ? 'All hardware peripheral signal lines connected.'
          : `${floatingSensorsCount} open signal pin(s) identified in circuit.`,
    });

    // Score Calculation
    let score = 100;
    if (shortCircuitDetected) score -= 80;
    if (!mcuNode) score -= 50;
    if (!hasCommonGround) score -= 25;
    if (!hasPowerRail) score -= 20;
    score -= Math.min(25, floatingSensorsCount * 5);
    score = Math.max(0, Math.min(100, score));

    const overallStatus: ValidationStatus =
      shortCircuitDetected || !mcuNode || (!hasCommonGround && peripheralNodes.length > 0)
        ? 'FAIL'
        : score >= 80
        ? 'PASS'
        : 'UNKNOWN';

    return {
      overallStatus,
      score,
      issues,
      rules,
      metrics: {
        totalNodes: nodes.length,
        totalWires: wires.length,
        hasCommonGround,
        hasPowerRail,
        shortCircuitDetected,
        floatingSensorsCount,
      },
      validatedAt: new Date().toISOString(),
    };
  }

  /**
   * Static Code Analyzer & Firmware Validation Engine
   */
  validateCode(code: string, language: CodeLanguage): CodeValidationResult {
    const declaredPins: DeclaredPinUsage[] = [];
    const usedLibraries: string[] = [];
    const syntaxErrors: string[] = [];
    const recommendations: string[] = [];

    // Check libraries (#include <...>)
    const libRegex = /#include\s*[<"]([^>"]+)[>"]/g;
    let libMatch;
    while ((libMatch = libRegex.exec(code)) !== null) {
      usedLibraries.push(libMatch[1]);
    }

    // Extract #define PIN_... X
    const defineRegex = /#define\s+([A-Za-z0-9_]+)\s+([0-9A-Za-z_]+)/g;
    let defMatch;
    while ((defMatch = defineRegex.exec(code)) !== null) {
      const name = defMatch[1];
      const val = defMatch[2];
      if (/pin|trig|echo|led|buzzer|motor|servo|pot/i.test(name) || !isNaN(Number(val))) {
        declaredPins.push({ pinName: name, pinNumber: isNaN(Number(val)) ? val : Number(val) });
      }
    }

    // Extract const int pin = X;
    const constPinRegex = /(?:const\s+int|int)\s+([A-Za-z0-9_]+)\s*=\s*([0-9]+)\s*;/g;
    let constMatch;
    while ((constMatch = constPinRegex.exec(code)) !== null) {
      const name = constMatch[1];
      const val = Number(constMatch[2]);
      if (!declaredPins.some((d) => d.pinName === name)) {
        declaredPins.push({ pinName: name, pinNumber: val });
      }
    }

    // Extract pinMode(X, MODE)
    const pinModeRegex = /pinMode\s*\(\s*([A-Za-z0-9_]+)\s*,\s*(INPUT|OUTPUT|INPUT_PULLUP)\s*\)/g;
    let pmMatch;
    while ((pmMatch = pinModeRegex.exec(code)) !== null) {
      const pinRef = pmMatch[1];
      const mode = pmMatch[2] as 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';
      const existing = declaredPins.find((d) => d.pinName === pinRef || String(d.pinNumber) === pinRef);
      if (existing) {
        existing.mode = mode;
      } else {
        declaredPins.push({
          pinName: isNaN(Number(pinRef)) ? pinRef : `PIN_${pinRef}`,
          pinNumber: isNaN(Number(pinRef)) ? pinRef : Number(pinRef),
          mode,
        });
      }
    }

    // Timing analysis (delay vs millis)
    const hasDelay = /delay\s*\(\s*(\d+)\s*\)/.test(code);
    const delayMatches = [...code.matchAll(/delay\s*\(\s*(\d+)\s*\)/g)];
    let longestDelayMs = 0;
    delayMatches.forEach((m) => {
      const ms = parseInt(m[1], 10);
      if (ms > longestDelayMs) longestDelayMs = ms;
    });

    const usesMillis = /millis\s*\(\s*\)/.test(code);

    let timingRating: 'NON_BLOCKING_OPTIMAL' | 'MODERATE_DELAYS' | 'HEAVY_BLOCKING_WARNING' = 'NON_BLOCKING_OPTIMAL';
    if (longestDelayMs > 500) {
      timingRating = 'HEAVY_BLOCKING_WARNING';
      recommendations.push(
        `Your code contains a blocking delay of ${longestDelayMs}ms. In real-time robotic systems, consider using millis() timing to keep sensor sampling responsive.`
      );
    } else if (hasDelay) {
      timingRating = 'MODERATE_DELAYS';
    }

    // Syntax checks
    if (language === 'cpp') {
      const hasSetup = /void\s+setup\s*\(\s*\)/.test(code);
      const hasLoop = /void\s+loop\s*\(\s*\)/.test(code);

      if (!hasSetup) {
        syntaxErrors.push("Missing required Arduino initialization routine: 'void setup()'.");
      }
      if (!hasLoop) {
        syntaxErrors.push("Missing required Arduino execution routine: 'void loop()'.");
      }

      // Check matching braces
      const openBraces = (code.match(/\{/g) || []).length;
      const closeBraces = (code.match(/\}/g) || []).length;
      if (openBraces !== closeBraces) {
        syntaxErrors.push(`Unmatched curly braces: found ${openBraces} opening '{' and ${closeBraces} closing '}'.`);
      }
    }

    const syntaxStatus = syntaxErrors.length === 0 ? 'PASS' : 'FAIL';
    const isValid = syntaxErrors.length === 0 && declaredPins.length > 0;

    return {
      isValid,
      syntaxStatus,
      declaredPins,
      usedLibraries,
      timingAnalysis: {
        hasBlockingDelay: hasDelay,
        longestDelayMs,
        usesMillis,
        rating: timingRating,
      },
      syntaxErrors,
      recommendations,
      validatedAt: new Date().toISOString(),
    };
  }

  /**
   * Circuit ↔ Code Co-validation Engine
   * Compares the actual wires on the microcontroller with pin declarations in code.
   */
  correlateCircuitAndCode(
    nodes: LabCircuitNode[],
    wires: LabCircuitWire[],
    codeVal: CodeValidationResult
  ): CircuitCodeCorrelation {
    const mcuNode = nodes.find((n) => n.category === 'mcu');
    const correlations: PinCorrelationMatch[] = [];

    if (!mcuNode) {
      return {
        overallStatus: 'UNKNOWN',
        matchesCount: 0,
        mismatchesCount: 0,
        correlations: [],
        summary: 'No microcontroller present to correlate with software firmware.',
      };
    }

    // Map each wired pin on the MCU
    const wiredMcuPins: Array<{ pinId: string; pinName: string; connectedNodeName: string; signalType: string }> = [];

    wires.forEach((w) => {
      if (w.fromNodeId === mcuNode.id) {
        const pin = mcuNode.pins.find((p) => p.id === w.fromPinId);
        const targetNode = nodes.find((n) => n.id === w.toNodeId);
        if (pin && targetNode && pin.type !== 'power_vcc' && pin.type !== 'ground') {
          wiredMcuPins.push({
            pinId: pin.id,
            pinName: pin.name,
            connectedNodeName: targetNode.name,
            signalType: w.signalType,
          });
        }
      } else if (w.toNodeId === mcuNode.id) {
        const pin = mcuNode.pins.find((p) => p.id === w.toPinId);
        const sourceNode = nodes.find((n) => n.id === w.fromNodeId);
        if (pin && sourceNode && pin.type !== 'power_vcc' && pin.type !== 'ground') {
          wiredMcuPins.push({
            pinId: pin.id,
            pinName: pin.name,
            connectedNodeName: sourceNode.name,
            signalType: w.signalType,
          });
        }
      }
    });

    let matchesCount = 0;
    let mismatchesCount = 0;

    // Check each declared pin in code against wired pins
    codeVal.declaredPins.forEach((codePin) => {
      const pinNumStr = String(codePin.pinNumber);
      // Look for a wired pin matching D<number> or Pin <number>
      const match = wiredMcuPins.find(
        (w) =>
          w.pinName.toLowerCase().includes(`d${pinNumStr}`) ||
          w.pinId.toLowerCase().includes(`pin-d${pinNumStr}`) ||
          w.pinName.toLowerCase().includes(`a${pinNumStr}`) ||
          w.pinId.toLowerCase().includes(`pin-a${pinNumStr}`)
      );

      if (match) {
        matchesCount++;
        correlations.push({
          pinIdentifier: `Pin ${pinNumStr} (${codePin.pinName})`,
          circuitConnection: {
            nodeName: match.connectedNodeName,
            pinName: match.pinName,
            signalType: match.signalType,
          },
          codeDeclaration: {
            pinName: codePin.pinName,
            pinNumber: codePin.pinNumber,
            mode: codePin.mode,
          },
          status: 'MATCH',
          message: `Hardware wire on ${match.pinName} successfully matches code definition '${codePin.pinName}'.`,
        });
      } else {
        mismatchesCount++;
        correlations.push({
          pinIdentifier: `Pin ${pinNumStr} (${codePin.pinName})`,
          codeDeclaration: {
            pinName: codePin.pinName,
            pinNumber: codePin.pinNumber,
            mode: codePin.mode,
          },
          status: 'CODE_ONLY',
          message: `Firmware declares '${codePin.pinName}' on Pin ${pinNumStr}, but no jumper wire connects to this pin in the circuit canvas.`,
        });
      }
    });

    // Check for wires without code declarations
    wiredMcuPins.forEach((wire) => {
      const matchInCorrelations = correlations.find((c) => c.circuitConnection?.pinName === wire.pinName);
      if (!matchInCorrelations) {
        mismatchesCount++;
        correlations.push({
          pinIdentifier: wire.pinName,
          circuitConnection: {
            nodeName: wire.connectedNodeName,
            pinName: wire.pinName,
            signalType: wire.signalType,
          },
          status: 'CIRCUIT_ONLY',
          message: `Jumper wire connects ${wire.connectedNodeName} to ${wire.pinName}, but firmware does not declare or initialize this pin.`,
        });
      }
    });

    const overallStatus: ValidationStatus =
      matchesCount > 0 && mismatchesCount === 0
        ? 'PASS'
        : matchesCount > 0
        ? 'UNKNOWN' // partially matched
        : 'FAIL';

    const summary =
      overallStatus === 'PASS'
        ? `All ${matchesCount} microcontroller I/O pin mappings correlate perfectly between schematic wiring and firmware code.`
        : `${matchesCount} pin(s) matched, with ${mismatchesCount} discrepancies detected between schematic wiring and firmware constants.`;

    return {
      overallStatus,
      matchesCount,
      mismatchesCount,
      correlations,
      summary,
    };
  }

  /**
   * Digital Twin Simulation & Telemetry Engine
   * Calculates realistic telemetry outputs for the experiment workbench
   */
  simulateTelemetry(
    params: {
      obstacleDistanceCm: number;
      ambientLightLux: number;
      batteryVoltage: number;
      motorThrottlePercent: number;
      buttonPressed: boolean;
    },
    circuit: CircuitValidationResult,
    codeVal: CodeValidationResult
  ): {
    serialLines: string[];
    sensorValues: {
      echoDurationMicros: number;
      calculatedDistanceCm: number;
      analogAdcValue: number;
      motorPwmDutyCycle: number;
      buzzerActive: boolean;
      warningTriggered: boolean;
    };
    simulatedBehavior: string;
  } {
    const isCircuitPass = circuit.overallStatus === 'PASS';
    const isCodePass = codeVal.isValid;

    if (!isCircuitPass) {
      return {
        serialLines: [
          '[SIMULATOR]: Circuit validation incomplete or short circuit present.',
          '[SIMULATOR]: Power inhibited to prevent virtual hardware brownout.',
        ],
        sensorValues: {
          echoDurationMicros: 0,
          calculatedDistanceCm: 0,
          analogAdcValue: 0,
          motorPwmDutyCycle: 0,
          buzzerActive: false,
          warningTriggered: false,
        },
        simulatedBehavior: 'Circuit safety lock active. Resolve wiring errors before simulating firmware loop.',
      };
    }

    // Physical Time-of-flight acoustic physics
    // Duration (µs) = (Distance cm * 2) / 0.0343 cm/µs
    const echoDurationMicros = Math.round((params.obstacleDistanceCm * 2) / 0.0343);
    const calculatedDistanceCm = params.obstacleDistanceCm;

    // Analog ADC (0 to 1023) mapped from Lux or Potentiometer
    const analogAdcValue = Math.min(1023, Math.round((params.ambientLightLux / 1000) * 1023));

    // Motor PWM Duty Cycle (0 to 255)
    let motorPwmDutyCycle = Math.round((params.motorThrottlePercent / 100) * 255);
    const isProximityTriggered = calculatedDistanceCm < 20;

    let buzzerActive = false;
    if (isProximityTriggered) {
      buzzerActive = true;
      motorPwmDutyCycle = 0; // Emergency obstacle stop
    }

    const serialLines: string[] = [];
    const timestamp = new Date().toLocaleTimeString();

    serialLines.push(`[${timestamp}] [COM3 @ 9600 BAUD]: Ultrasonic Pulse Width: ${echoDurationMicros} µs`);
    serialLines.push(`[${timestamp}] Obstacle Distance: ${calculatedDistanceCm} cm`);
    serialLines.push(`[${timestamp}] Ambient ADC Sensor [A0]: ${analogAdcValue} (Voltage: ${(analogAdcValue * 5 / 1023).toFixed(2)}V)`);

    if (isProximityTriggered) {
      serialLines.push(`[${timestamp}] >> COLLISION AVOIDANCE TRIGGERED (<20cm)`);
      serialLines.push(`[${timestamp}] >> Command: Motors STOPPED (PWM: 0), Piezo Tone ON`);
    } else {
      serialLines.push(`[${timestamp}] >> Propulsion Normal: Dual TT Motors PWM: ${motorPwmDutyCycle}`);
    }

    if (params.buttonPressed) {
      serialLines.push(`[${timestamp}] >> User Pushbutton Pressed (Pin D2 Triggered)`);
    }

    let simulatedBehavior = `Sensor detects obstacle at ${calculatedDistanceCm} cm. `;
    if (isProximityTriggered) {
      simulatedBehavior += 'Collision avoidance routine engaged: motors halted, warning tone activated.';
    } else {
      simulatedBehavior += `Clear path ahead: vehicle advancing with throttle PWM ${motorPwmDutyCycle}/255.`;
    }

    return {
      serialLines,
      sensorValues: {
        echoDurationMicros,
        calculatedDistanceCm,
        analogAdcValue,
        motorPwmDutyCycle,
        buzzerActive,
        warningTriggered: isProximityTriggered,
      },
      simulatedBehavior,
    };
  }

  /**
   * Persists a student's Digital Lab session to Supabase with local fallback
   */
  async saveLabSession(session: DigitalLabSession): Promise<void> {
    try {
      // Local fallback immediately for instant UI response
      localStorage.setItem(`craftolearn_lab_${session.userId}_${session.projectId}`, JSON.stringify(session));

      await storeSet(
        LAB_SESSIONS_COLLECTION,
        session.id,
        {
          ...session,
          updatedAt: new Date().toISOString(),
        },
        true
      );
    } catch (err) {
      console.warn('Notice: Remote lab session save deferred; stored in local browser state.', err);
    }
  }

  /**
   * Retrieves a student's saved Digital Lab session
   */
  async getLabSession(userId: string, projectId: string): Promise<DigitalLabSession | null> {
    try {
      const docId = `lab-${userId}-${projectId}`;
      const data = await storeGet<DigitalLabSession>(LAB_SESSIONS_COLLECTION, docId, {
        authRequired: true,
      });
      if (data) {
        return data;
      }
    } catch (err) {
      console.warn('Notice: Remote lab session read deferred; loading from local storage.', err);
    }

    // Fallback to local storage
    try {
      const raw = localStorage.getItem(`craftolearn_lab_${userId}_${projectId}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (localErr) {
      console.warn('Could not read from localStorage:', localErr);
    }

    return null;
  }

  /**
   * Compiles and signs an official Lab Evidence Snapshot
   */
  compileEvidenceSnapshot(
    session: DigitalLabSession,
    userProfile?: { name?: string; email?: string }
  ): LabEvidenceSnapshot {
    const circuitVal = session.circuitValidation || this.validateCircuit(session.circuitNodes, session.circuitWires);
    const codeVal = session.codeValidation || this.validateCode(session.code, session.codeLanguage);
    const correlation = session.correlation || this.correlateCircuitAndCode(session.circuitNodes, session.circuitWires, codeVal);

    const snapshot: LabEvidenceSnapshot = {
      id: `ev-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      userId: session.userId,
      userName: userProfile?.name || 'Student Maker',
      userEmail: userProfile?.email || '',
      projectId: session.projectId,
      projectTitle: session.projectSlug.replace(/-/g, ' ').toUpperCase(),
      projectSlug: session.projectSlug,
      circuitSummary: {
        nodeCount: session.circuitNodes.length,
        wireCount: session.circuitWires.length,
        componentsList: session.circuitNodes.map((n) => n.name),
        validationStatus: circuitVal.overallStatus,
        validationScore: circuitVal.score,
      },
      codeSummary: {
        language: session.codeLanguage,
        snippet: session.code.slice(0, 1500),
        syntaxStatus: codeVal.syntaxStatus,
        declaredPins: codeVal.declaredPins.map((p) => `${p.pinName} (#${p.pinNumber})`),
        usesNonBlockingTiming: codeVal.timingAnalysis.usesMillis,
      },
      correlationSummary: {
        status: correlation.overallStatus,
        matchedCount: correlation.matchesCount,
        mismatchCount: correlation.mismatchesCount,
      },
      experimentSummary: {
        trialsCount: session.observations.length,
        observations: [...session.observations],
      },
      studentReflection: `Completed hands-on digital circuit schematic validation (${circuitVal.score}% integrity score) and correlated ${correlation.matchesCount} hardware pinout jumpers with firmware control logic. Logged ${session.observations.length} empirical experiment observations.`,
      createdAt: new Date().toISOString(),
      isVerified: circuitVal.overallStatus === 'PASS' && codeVal.isValid,
    };

    return snapshot;
  }
}

export const digitalLabService = new DigitalLabService();
