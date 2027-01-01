export const BRAND_NAME = 'CraftoLearn';
export const BRAND_LEGAL_OWNER = 'Origlena';
export const BRAND_TAGLINE = 'DIY Electronics Kits | Learn | Build | Innovate';
export const BRAND_CANONICAL_URL = 'https://www.craftolearn.in';

export const BRAND_ALTERNATE_NAMES: readonly string[] = [
  'CraftoLearn',
  'Crafto Learn',
  'Crafto',
  'Craftolearn',
  'CraftoLearn India',
  'CraftoLearn by Origlena',
  'Origlena',
];

export const BRAND_REGIONAL_DISPATCH =
  'Pan-India delivery to serviceable PIN codes across India — Free Delivery on orders of ₹999 or more (₹49 flat shipping below ₹999).';

export type SeoCategoryType = 'kit' | 'part';

export interface SeoCategoryFaq {
  question: string;
  answer: string;
}

export interface SeoCategoryConfig {
  slug: string;
  type: SeoCategoryType;
  label: string;
  path: string;
  title: string;
  h1: string;
  metaDescription: string;
  keywords: string;
  filterMatch: readonly string[];
  bottomGuideTitle: string;
  bottomGuideParagraphs: readonly string[];
  faqs: readonly SeoCategoryFaq[];
}

export const KIT_SEO_CATEGORIES: readonly SeoCategoryConfig[] = [
  {
    slug: 'arduino',
    type: 'kit',
    label: 'Arduino Kits',
    path: '/kits/arduino',
    title: 'Arduino Project Kits India — Starter & Uno Kits with Code | CraftoLearn',
    metaDescription:
      'Buy bench-tested Arduino Uno & Nano DIY project kits in India with step-by-step wiring diagrams, working code, 5-Step Learn guides & STEM certificates.',
    keywords:
      'Arduino kit India, Arduino starter kit with code, Arduino Uno project kit, DIY Arduino projects for students, CraftoLearn Arduino, Crafto Learn',
    h1: 'Arduino Project Kits for Students & Makers',
    filterMatch: ['arduino', 'uno', 'nano', 'mega', 'atmega', 'starter', 'radar', 'buzzer', 'led'],
    bottomGuideTitle: 'Why Start with a CraftoLearn Arduino Kit in India?',
    bottomGuideParagraphs: [
      'CraftoLearn (also searched as Crafto Learn or Crafto), built by Origlena, pre-tests every microcontroller board, sensor, and jumper pack before dispatch so students never lose project week to a faulty clone or missing library.',
      'Each Arduino project kit pairs physical hardware with a 5-Step Learn guide containing clear pin-by-pin wiring tables, verified Arduino IDE sketches, troubleshooting checkpoints, and viva preparation notes tailored for Class 8–12, Atal Tinkering Labs (ATL), diploma, and B.Tech learners.',
      'Orders ship across India (Pan-India) with dispatch in 1–2 business days, delivery in 3–7 business days, free shipping on orders of ₹999 or more (₹49 flat below ₹999), and a 7-day DOA replacement policy.',
    ],
    faqs: [
      {
        question: 'Do CraftoLearn Arduino kits include working code and wiring diagrams?',
        answer:
          'Yes. Every complete CraftoLearn project kit unlocks its interactive 5-Step Learn guide inside /learn with pin-by-pin wiring guides, tested Arduino sketches, troubleshooting FAQs, and viva notes.',
      },
      {
        question: 'Are these Arduino kits suitable for complete beginners?',
        answer:
          'Yes. Our starter and beginner kits require zero prior soldering — you assemble circuits on a solderless breadboard using labeled jumper wires.',
      },
      {
        question: 'How fast is Pan-India delivery?',
        answer:
          'Orders are dispatched in 1–2 business days and delivered across serviceable PIN codes in India within 3–7 business days. Free delivery applies on orders of ₹999 or more (₹49 flat shipping below ₹999).',
      },
    ],
  },
  {
    slug: 'esp32-iot',
    type: 'kit',
    label: 'ESP32 & IoT Kits',
    path: '/kits/esp32-iot',
    title: 'ESP32 & IoT Project Kits India — Wi-Fi & Smart Automation | CraftoLearn',
    metaDescription:
      'Shop pre-tested ESP32 & NodeMCU IoT project kits in India with cloud dashboard tutorials, wiring pinouts, firmware code & verified STEM certificates.',
    keywords:
      'ESP32 kit India, IoT project kit for engineering, NodeMCU smart home kit, ESP32 Wi-Fi DIY kit, CraftoLearn IoT, Crafto Learn ESP32',
    h1: 'ESP32 & IoT Automation Project Kits',
    filterMatch: ['esp32', 'esp8266', 'nodemcu', 'iot', 'wifi', 'wi-fi', 'bluetooth', 'smart', 'automation', 'cloud', 'relay', 'mqtt'],
    bottomGuideTitle: 'Build Real Wi-Fi & Cloud IoT Systems with Tested Hardware',
    bottomGuideParagraphs: [
      'Internet of Things projects are among the most popular submissions for engineering mini-projects, college hackathons, and senior school exhibitions. CraftoLearn by Origlena bundles ESP32 and ESP8266 boards with matched relays, power protection, and calibrated sensors so Wi-Fi brownouts and logic-level mismatches are solved up front.',
      'Inside the 5-Step Learn guide unlocked by each kit, makers follow step-by-step flashing instructions, board-manager setup, sensor calibration, and live testing checklists.',
      'Whether you are prototyping a smart irrigation rig, home automation dashboard, or air-quality monitor anywhere across India, our pre-tested IoT kits help you go from unboxing to working demo faster.',
    ],
    faqs: [
      {
        question: 'What is the difference between ESP32 and Arduino Uno kits?',
        answer:
          'Arduino Uno is ideal for foundational sensors, LEDs, and robotics logic. ESP32 adds built-in Wi-Fi and Bluetooth with faster dual-core processing, making it the go-to choice for smart IoT and mobile dashboard projects.',
      },
      {
        question: 'Do ESP32 kits come with board-setup instructions for Arduino IDE?',
        answer:
          'Yes. Every CraftoLearn ESP32 kit includes step-by-step driver installation, board manager URLs, required libraries, and tested firmware inside its 5-Step Learn guide.',
      },
      {
        question: 'Can I earn a verified STEM certificate after building an IoT kit?',
        answer:
          'Yes. Complete the 5-Step Learn milestones and submit your build photo for review to receive a publicly verifiable CraftoLearn STEM certificate.',
      },
    ],
  },
  {
    slug: 'robotics',
    type: 'kit',
    label: 'Robotics Kits',
    path: '/kits/robotics',
    title: 'Robotics Kits for Students India — Line Follower & Rover Kits | CraftoLearn',
    metaDescription:
      'Build obstacle-avoiding, line-following & Bluetooth robotics kits with motors, drivers, ultrasonic sensors, chassis & guided code from CraftoLearn India.',
    keywords:
      'robotics kit for students India, obstacle avoiding robot kit, line follower robot kit, DIY Arduino car kit, CraftoLearn robotics',
    h1: 'DIY Robotics & Autonomous Rover Kits',
    filterMatch: ['robot', 'robotics', 'robotic', 'rover', 'autonomous car', 'line follower', 'line-follower', 'obstacle avoiding', 'obstacle-avoiding', 'chassis', '2wd', '4wd', 'sumo bot', 'mecanum'],
    bottomGuideTitle: 'Hands-On Robotics Learning from Mechanics to Motion Control',
    bottomGuideParagraphs: [
      'A working robot brings together mechanical chassis assembly, motor-driver power electronics, and closed-loop sensor programming. When stocked, CraftoLearn robotics kits by Origlena pair matched motors, drivers, and sensors with step-by-step wiring guides.',
      'Each complete kit ships with pre-checked hardware and links to a structured 5-Step Learn guide covering polarity checks, sensor calibration, code uploads, and verification.',
      'We ship Pan-India to serviceable PIN codes across India — with free shipping on orders of ₹999 or more (₹49 flat below ₹999).',
    ],
    faqs: [
      {
        question: 'Do robotics kits work without soldering?',
        answer:
          'Most CraftoLearn student robotics kits are designed with screw terminals, jumper wires, and breadboard connections so you can assemble and test without a soldering iron.',
      },
      {
        question: 'Can I buy replacement motors or ultrasonic sensors separately?',
        answer:
          'Yes. Visit our Spare Parts section (/parts/motors-drivers and /parts/sensors) to order individual L298N drivers, DC gear motors, servos, wheels, and HC-SR04 sensors.',
      },
      {
        question: 'Are robotics kits suitable for school competitions and ATL labs?',
        answer:
          'Yes. Our robotics kits are built for CBSE/ICSE school exhibitions, Atal Tinkering Labs (ATL), polytechnic labs, and first-year engineering robotics clubs.',
      },
    ],
  },
  {
    slug: 'school-science-fair',
    type: 'kit',
    label: 'School & Science Fair Kits',
    path: '/kits/school-science-fair',
    title: 'School Science Fair Project Kits India — Ready to Build | CraftoLearn',
    metaDescription:
      'Discover working school science fair & ATL exhibition kits with step-by-step wiring, clear viva Q&A, working code & easy assembly across India.',
    keywords:
      'school science fair project kit India, working science exhibition model, ATL lab kit, CBSE ICSE electronics project kit, INSPIRE award kit',
    h1: 'School Science Fair & Exhibition Project Kits',
    filterMatch: ['school', 'science', 'fair', 'exhibition', 'atl', 'ncsc', 'inspire', 'student', 'beginner', 'starter', 'smart', 'alarm', 'radar', 'solar'],
    bottomGuideTitle: 'Exhibition-Ready Working Models with Viva Preparation',
    bottomGuideParagraphs: [
      'Students preparing for school science exhibitions, NCSC, INSPIRE Awards, or Atal Tinkering Lab showcases need working hardware they genuinely understand and can explain to judges. CraftoLearn (Crafto Learn) builds every student kit with clean wiring layouts and plain-language concept guides.',
      'Beyond the components in the box, our 5-Step Learn guide provides working principle explanations, circuit diagrams, common judge viva questions with answers, and quick fault-recovery steps if a wire loosens during exhibition day.',
      'Parents and teachers across India rely on Origlena and CraftoLearn for timely dispatch, pre-tested hardware, and free delivery on orders of ₹999 or more.',
    ],
    faqs: [
      {
        question: 'Which grades are CraftoLearn science fair kits designed for?',
        answer:
          'Our kits serve students from Class 6–12 as well as Atal Tinkering Lab (ATL) teams, with clear Beginner, Intermediate, and Advanced difficulty ratings on every listing.',
      },
      {
        question: 'Do the kits include viva questions for science exhibition judges?',
        answer:
          'Yes. Each kit includes a viva preparation preview on its public Guide page (/guides) and full Q&A notes inside its 5-Step Learn guide.',
      },
      {
        question: 'Do schools get bulk order support?',
        answer:
          'Yes. Teachers and STEM coordinators can contact CraftoLearn via /contact for classroom packs, ATL lab refills, and GST-ready institutional quotations.',
      },
    ],
  },
  {
    slug: 'engineering-projects',
    type: 'kit',
    label: 'Engineering Project Kits',
    path: '/kits/engineering-projects',
    title: 'Engineering Mini Project Kits India — Diploma & B.Tech | CraftoLearn',
    metaDescription:
      'Pre-tested ECE, EEE & CSE engineering mini-project kits using Arduino, ESP32, sensors & actuators with documentation, firmware & certificate in India.',
    keywords:
      'engineering mini project kit India, B.Tech IoT project kit, diploma electronics project, ECE EEE final year kit, CraftoLearn engineering',
    h1: 'Diploma & B.Tech Engineering Project Kits',
    filterMatch: ['engineering', 'b.tech', 'diploma', 'esp32', 'iot', 'arduino', 'radar', 'sensor', 'automation', 'smart', 'intermediate', 'advanced', 'monitoring'],
    bottomGuideTitle: 'Reliable Prototype Hardware for Diploma & B.Tech Submissions',
    bottomGuideParagraphs: [
      'When lab evaluations and internal vivas approach, sourcing genuine boards, calibrating sensors, and debugging power supplies across multiple vendors wastes critical weeks. CraftoLearn by Origlena consolidates verified components into cohesive engineering mini-project boxes tested together as working systems.',
      'Every kit unlocks structured 5-Step Learn documentation covering block architecture, pinout tables, firmware source code, calibration methodology, and troubleshooting flows suitable for ECE, EEE, CSE, and Instrumentation coursework.',
      'Order online with instant UPI checkout, Pan-India courier tracking, free shipping on orders of ₹999 or more, and 7-day DOA replacement protection.',
    ],
    faqs: [
      {
        question: 'Can I modify the provided firmware code for my final project?',
        answer:
          'Absolutely. All sketches and configuration files inside the 5-Step Learn guide are fully editable so you can extend features, adjust thresholds, or connect custom dashboards.',
      },
      {
        question: 'Are spare components available if I want to expand my prototype?',
        answer:
          'Yes. You can add extra microcontrollers, relays, displays, sensors, and breadboards from /parts in the same cart.',
      },
      {
        question: 'Does CraftoLearn issue a completion certificate for engineering builds?',
        answer:
          'Yes. Students who assemble their kit, complete the 5-Step Learn milestones, and pass verification receive a shareable certificate validated at /verify-certificate.',
      },
    ],
  },
];

export const PART_SEO_CATEGORIES: readonly SeoCategoryConfig[] = [
  {
    slug: 'microcontrollers',
    type: 'part',
    label: 'Microcontrollers',
    path: '/parts/microcontrollers',
    title: 'Buy Arduino, ESP32 & NodeMCU Boards Online India | CraftoLearn',
    metaDescription:
      'Shop genuine bench-tested Arduino Uno, Nano, Mega, ESP32 & ESP8266 NodeMCU development boards Pan-India with fast shipping.',
    keywords:
      'buy Arduino Uno India, ESP32 board price India, NodeMCU ESP8266 online, microcontroller boards India, CraftoLearn parts',
    h1: 'Microcontroller Boards — Arduino, ESP32 & NodeMCU',
    filterMatch: ['arduino', 'uno', 'nano', 'mega', 'esp32', 'esp8266', 'nodemcu', 'microcontroller', 'board', 'atmega', 'rp2040', 'pico', 'usb cable'],
    bottomGuideTitle: 'Bench-Tested Development Boards Without Bootloader Surprises',
    bottomGuideParagraphs: [
      'A single defective USB-to-serial chip can stall an entire robotics or IoT build. CraftoLearn (Crafto Learn) by Origlena visually inspects and bench-tests microcontroller batches so your Arduino Uno, Nano, ESP32, or NodeMCU flashes cleanly on the first plug-in.',
      'Not sure which board fits your project? Choose Arduino Uno or Nano for 5V sensor compatibility and classroom robotics; step up to ESP32 when you need Wi-Fi, Bluetooth, faster clocks, and extra ADC channels for smart IoT dashboards.',
      'Shipped Pan-India to serviceable PIN codes across India with free delivery on orders of ₹999 or more (₹49 flat below ₹999).',
    ],
    faqs: [
      {
        question: 'Do spare microcontroller boards include 5-Step Learn access?',
        answer:
          '5-Step Learn access, step-by-step project firmware, and verified STEM certificates are unlocked exclusively with complete Project Kits (/kits). Spare parts are shipped for repairs, upgrades, and custom builds.',
      },
      {
        question: 'Are CraftoLearn Arduino and ESP32 boards tested before shipping?',
        answer:
          'Yes. Every hardware batch is checked for power regulation, pin integrity, and serial communication before dispatch.',
      },
      {
        question: 'Which board should beginners buy first?',
        answer:
          'For first-time electronics builders, the Arduino Uno offers the easiest wiring layout and broadest library support. For Wi-Fi projects, start with an ESP32 DevKit.',
      },
    ],
  },
  {
    slug: 'sensors',
    type: 'part',
    label: 'Sensors',
    path: '/parts/sensors',
    title: 'Electronic Sensors Online India — Ultrasonic, IR & DHT11 | CraftoLearn',
    metaDescription:
      'Buy HC-SR04 ultrasonic, IR obstacle, DHT11/DHT22 temperature, soil moisture, LDR & gas sensors online in India at student-friendly prices.',
    keywords:
      'buy electronic sensors India, HC-SR04 ultrasonic sensor price, IR sensor module, DHT11 DHT22 sensor India, CraftoLearn sensors',
    h1: 'Electronic Sensors for Arduino & ESP32 Projects',
    filterMatch: ['sensor', 'hc-sr04', 'ultrasonic', 'ir ', 'infrared', 'dht', 'temperature', 'humidity', 'soil', 'moisture', 'ldr', 'mq-', 'gas', 'pir', 'motion', 'rain', 'flame', 'sound', 'mpu', 'gyro'],
    bottomGuideTitle: 'Reliable Sensor Modules for Accurate Readings',
    bottomGuideParagraphs: [
      'Sensors let your microcontroller measure the physical world — distance, motion, temperature, humidity, soil moisture, gas concentration, and light. CraftoLearn by Origlena stocks the exact sensor modules used across school science fairs, Atal Tinkering Labs, and B.Tech prototypes.',
      'Pair ultrasonic HC-SR04 and IR obstacle sensors with our motor drivers for autonomous rovers, or combine DHT11/DHT22 and soil moisture probes with an ESP32 for smart agriculture and indoor monitoring.',
      'Fast Pan-India dispatch, carefully packed in anti-static sleeves with free shipping on orders of ₹999 or more (₹49 flat below ₹999).',
    ],
    faqs: [
      {
        question: 'Do these sensors work with both Arduino and ESP32?',
        answer:
          'Most digital sensors work with both boards. When connecting 5V echo pins like the HC-SR04 to a 3.3V ESP32 GPIO, use a simple resistor voltage divider to protect the pin.',
      },
      {
        question: 'How are delicate sensor modules packed for shipping?',
        answer:
          'Sensitive modules and pins are packed with protective foam/sleeves to prevent bent headers during transit across India.',
      },
      {
        question: 'Can I combine sensors with a kit in one order?',
        answer:
          'Yes. Add any spare sensors from /parts alongside a Project Kit from /kits in the same cart — orders ₹999 or above ship free.',
      },
    ],
  },
  {
    slug: 'motors-drivers',
    type: 'part',
    label: 'Motors & Drivers',
    path: '/parts/motors-drivers',
    title: 'Motors, Servos & L298N Drivers Online India | CraftoLearn',
    metaDescription:
      'Shop BO gear motors, SG90/MG995 servo motors, L298N & L293D motor drivers, wheels & robotics actuators in India with fast CraftoLearn delivery.',
    keywords:
      'L298N motor driver India, SG90 servo motor price, BO gear motor wheels, robotics motors online India, CraftoLearn',
    h1: 'Motors, Servos & Motor Driver Modules',
    filterMatch: ['motor', 'servo', 'sg90', 'mg995', 'mg996', 'l298', 'l293', 'driver', 'wheel', 'bo motor', 'gear', 'pump', 'actuator', 'stepper', 'relay', 'buzzer', 'chassis'],
    bottomGuideTitle: 'Matched Drive Electronics for Smooth Robotics Motion',
    bottomGuideParagraphs: [
      'Driving DC motors directly from microcontroller pins will damage your board. CraftoLearn (Crafto Learn) supplies dependable L298N/L293D H-bridge driver modules, SG90 micro servos, and high-torque BO gear motors engineered to work together safely.',
      'Whether you are upgrading a line-follower bot, building a radar scanner sweep with an SG90 servo, or automating a water pump through a relay module, you will find dependable student-ready actuators ready to ship from Origlena.',
      'Enjoy fast Pan-India shipping, transparent INR pricing, and free delivery on orders of ₹999 or more (₹49 flat below ₹999).',
    ],
    faqs: [
      {
        question: 'Why do I need an L298N motor driver with Arduino?',
        answer:
          'Arduino pins safely output only ~20–40 mA, while DC motors draw hundreds of milliamps. An L298N or L293D driver switches separate battery power safely while letting your code control direction and PWM speed.',
      },
      {
        question: 'Which servo motor is best for ultrasonic radar and small arms?',
        answer:
          'The compact SG90 9g micro servo is lightweight and ideal for ultrasonic radar projects, pan-tilt camera mounts, and lightweight robotic mechanisms.',
      },
      {
        question: 'What is your replacement policy on DOA motors or drivers?',
        answer:
          'Eligible defective or dead-on-arrival components are covered under CraftoLearn’s 7-day replacement policy (/returns).',
      },
    ],
  },
  {
    slug: 'displays-modules',
    type: 'part',
    label: 'Displays & Modules',
    path: '/parts/displays-modules',
    title: 'LCD, OLED Displays & Electronics Modules India | CraftoLearn',
    metaDescription:
      'Buy 16x2 I2C LCD displays, 0.96" OLED screens, relay modules, Bluetooth HC-05, power banks & LED matrices online in India from CraftoLearn.',
    keywords:
      '16x2 I2C LCD India, OLED display Arduino, relay module online India, HC-05 Bluetooth module, CraftoLearn displays',
    h1: 'LCD Displays, OLED Screens & Support Modules',
    filterMatch: ['display', 'lcd', 'oled', '16x2', '20x4', 'ssd1306', 'tft', 'screen', 'matrix', '7-segment', 'seven segment', 'hc-05', 'hc-06', 'rtc', 'ds3231', 'sd card', 'i2c backpack', 'max7219', 'tm1637'],
    bottomGuideTitle: 'Bring Sensor Data to Life with Clear Readouts',
    bottomGuideParagraphs: [
      'Local visual feedback turns a hidden circuit into a clear exhibition or lab instrument. This category lists LCD/OLED screens and dedicated readout or expansion modules when in stock at CraftoLearn by Origlena.',
      'I2C backpacks cut LCD wiring from six data pins down to just SDA and SCL, leaving extra GPIO pins free for sensors and actuators.',
      'All available display and support modules ship Pan-India to serviceable PIN codes across India with free delivery on orders of ₹999 or more (₹49 flat below ₹999).',
    ],
    faqs: [
      {
        question: 'Should I choose an I2C 16x2 LCD or an OLED screen?',
        answer:
          'A 16x2 I2C LCD is bright, rugged, and easy to read from a distance during science fairs. A 0.96" OLED display is ultra-compact and sharp for custom icons, graphs, and wearable prototypes.',
      },
      {
        question: 'Do I2C LCDs reduce the number of jumper wires needed?',
        answer:
          'Yes. Using an I2C backpack requires only four connections: VCC, GND, SDA, and SCL.',
      },
      {
        question: 'Are bulk display orders available for colleges and ATL labs?',
        answer:
          'Yes. Reach out through /contact for lab packs and bulk educational pricing across India.',
      },
    ],
  },
  {
    slug: 'breadboards-wires',
    type: 'part',
    label: 'Breadboards & Wires',
    path: '/parts/breadboards-wires',
    title: 'Breadboards, Jumper Wires & Resistors Online India | CraftoLearn',
    metaDescription:
      'Stock up on solderless breadboards, male-male/male-female jumper wire packs, resistors, batteries, holders & prototyping essentials in India.',
    keywords:
      'breadboard price India, jumper wires M-F M-M India, resistor pack Arduino, electronics prototyping supplies, CraftoLearn',
    h1: 'Breadboards, Jumper Wires & Prototyping Essentials',
    filterMatch: ['breadboard', 'jumper', 'wire', 'cable', 'resistor', 'capacitor', 'battery', 'holder', '9v', 'connector', 'switch', 'button', 'potentiometer', 'header', 'usb', 'power', 'adapter', 'diode'],
    bottomGuideTitle: 'Clean Wiring Makes Every Circuit Faster to Debug',
    bottomGuideParagraphs: [
      'Loose jumpers and flimsy breadboards cause more failed demos than bad code. CraftoLearn (Crafto Learn) by Origlena stocks snug-grip solderless breadboards, color-coded Male-to-Male, Male-to-Female, and Female-to-Female jumper packs, resistors, battery holders, and switches built for repeated classroom reuse.',
      'Bundle prototyping essentials alongside your next Arduino, ESP32, or sensor order to cross ₹999 and unlock free Pan-India delivery.',
      'Shipped carefully from our hardware desk to makers across India.',
    ],
    faqs: [
      {
        question: 'Which jumper wire type do I need for Arduino and sensors?',
        answer:
          'Keep all three handy: Male-to-Male for breadboard links, Male-to-Female to connect sensors/ultrasonic headers to Arduino pins, and Female-to-Female for direct module-to-module wiring.',
      },
      {
        question: 'Can breadboards be reused across multiple projects?',
        answer:
          'Yes. Solderless breadboards and jumper wires are completely reusable across dozens of school and engineering prototypes.',
      },
      {
        question: 'What is the minimum order for free shipping?',
        answer:
          'Orders of ₹999 or more qualify for free shipping anywhere in India. Smaller spare-part orders ship at a flat ₹49 rate.',
      },
    ],
  },
];

export const ALL_SEO_CATEGORIES: readonly SeoCategoryConfig[] = [
  ...KIT_SEO_CATEGORIES,
  ...PART_SEO_CATEGORIES,
];

export function getSeoCategoryBySlug(
  type: SeoCategoryType,
  slug?: string | null
): SeoCategoryConfig | undefined {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return undefined;
  const list = type === 'kit' ? KIT_SEO_CATEGORIES : PART_SEO_CATEGORIES;
  return list.find((cat) => cat.slug === clean);
}

export function getSeoCategoryByPath(pathname: string): SeoCategoryConfig | undefined {
  const clean = String(pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
  return ALL_SEO_CATEGORIES.find((cat) => cat.path === clean);
}

export function matchesSeoCategory(itemBlob: string, category: SeoCategoryConfig): boolean {
  const lower = String(itemBlob || '').toLowerCase();
  if (!lower) return false;
  return category.filterMatch.some((kw) => {
    const clean = kw.trim().toLowerCase();
    if (!clean) return false;
    // Short tokens (<= 4 chars) require word boundaries to avoid false substring hits (e.g. "led" in "detailed", "rtc" in "shortcut").
    if (clean.length <= 4 && /^[a-z0-9]+$/.test(clean)) {
      const re = new RegExp(`\\b${clean}\\b`, 'i');
      return re.test(lower);
    }
    return lower.includes(clean);
  });
}
