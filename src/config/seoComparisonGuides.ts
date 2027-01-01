export interface ComparisonGuideTable {
  heading: string;
  caption?: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface ComparisonGuideSection {
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface ComparisonGuideDecisionCard {
  title: string;
  points: readonly string[];
  ctaLabel: string;
  ctaHref: string;
}

export interface ComparisonGuideFaq {
  question: string;
  answer: string;
}

export interface ComparisonGuideConfig {
  slug: string;
  path: string;
  title: string;
  h1: string;
  metaDescription: string;
  keywords: string;
  categoryLabel: string;
  readTime: string;
  schemaType: 'Article' | 'TechArticle';
  publishedDate: string;
  updatedDate: string;
  intro: string;
  tables: readonly ComparisonGuideTable[];
  sections: readonly ComparisonGuideSection[];
  decisionCards?: readonly ComparisonGuideDecisionCard[];
  checklistTitle?: string;
  checklist?: readonly string[];
  faqs: readonly ComparisonGuideFaq[];
  relatedCategoryPaths: readonly string[];
  relatedProductKeywords: readonly string[];
  cta: {
    heading: string;
    description: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
  };
}

export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        const id = parsed.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

export const SEO_COMPARISON_GUIDES: readonly ComparisonGuideConfig[] = [
  {
    slug: 'arduino-uno-vs-esp32-which-kit-to-buy',
    path: '/guides/arduino-uno-vs-esp32-which-kit-to-buy',
    title: 'Arduino Uno vs ESP32: Best Kit for Students in India | CraftoLearn',
    h1: 'Arduino Uno vs ESP32: Which Kit Should You Buy in India?',
    metaDescription:
      'Compare Arduino Uno vs ESP32 on 5V vs 3.3V logic, Wi-Fi/BLE, ADC pins, student grade level, safety warnings, and Indian price bands before buying a kit.',
    keywords:
      'Arduino Uno vs ESP32 India, which kit to buy for students, Arduino or ESP32 for science fair, 5V vs 3.3V microcontroller safety, CraftoLearn buying guide',
    categoryLabel: 'Buying Guide & Comparison',
    readTime: '6 min read',
    schemaType: 'TechArticle',
    publishedDate: '2026-12-30',
    updatedDate: '2026-12-30',
    intro:
      'Choosing between an Arduino Uno kit and an ESP32 kit is the single most common decision for Indian school students, Atal Tinkering Lab (ATL) teams, diploma students, and first-year engineers. While both boards can be programmed in the Arduino IDE, they differ sharply in operating voltage, wireless features, pin safety, and project complexity.',
    tables: [
      {
        heading: 'Side-by-Side Technical & Student Comparison',
        columns: ['Feature', 'Arduino Uno (ATmega328P)', 'ESP32 DevKit (Dual-Core)'],
        rows: [
          ['Logic & GPIO Voltage', '5V TTL (forgiving with standard sensors)', '3.3V ONLY (5V on GPIO can damage board)'],
          ['Wi-Fi & Bluetooth', 'None built-in (needs external module)', 'Built-in Wi-Fi (802.11 b/g/n) & Bluetooth/BLE'],
          ['Processor & Memory', '16 MHz 8-bit, 2 KB SRAM, 32 KB Flash', '240 MHz 32-bit dual-core, 520 KB SRAM, 4 MB Flash'],
          ['ADC Resolution', '10-bit (0–1023), 6 analog pins', '12-bit (0–4095), ADC1 + ADC2 (Wi-Fi shares ADC2)'],
          ['Beginner Safety', 'Very high — easy breadboard wiring', 'Moderate — requires voltage divider for 5V echo pins'],
          ['Typical Student Level', 'Class 6–10, first-time electronics & robotics', 'Class 11–12, Diploma, B.Tech & IoT competitions'],
          ['Typical Indian Kit Band', '₹499–₹1,299 depending on sensors/chassis', '₹699–₹1,999 depending on relays/displays'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Critical 5V Damage Warning for ESP32 Builders',
        paragraphs: [
          'The most frequent hardware failure beginners encounter when upgrading from Arduino Uno to ESP32 is connecting a 5V sensor output directly into a 3.3V ESP32 GPIO pin. Modules like the HC-SR04 ultrasonic sensor output 5V on their Echo pin when powered from VIN.',
          'Whenever you interface a 5V output pin with an ESP32 input, place a simple two-resistor voltage divider (for example, 1kΩ between Echo and GPIO, and 2kΩ from GPIO to GND) to step 5V down safely to roughly 3.33V.',
        ],
      },
      {
        heading: 'When Arduino IDE Works Better on Each Board',
        paragraphs: [
          'Arduino Uno works out of the box with zero extra board manager URLs and supports almost every school tutorial written in the last decade. ESP32 requires installing the Espressif board package in Arduino IDE plus checking the COM port driver (CP2102 or CH340), which is covered step-by-step inside every CraftoLearn kit guide.',
        ],
      },
    ],
    decisionCards: [
      {
        title: 'Pick Arduino Uno if...',
        points: [
          'This is your very first electronics or robotics project',
          'You are building an offline obstacle-avoiding car, radar, alarm, or Class 6–10 science fair model',
          'You want direct 5V sensor plug-and-play without extra voltage dividers',
        ],
        ctaLabel: 'Browse Arduino Kits',
        ctaHref: '/kits/arduino',
      },
      {
        title: 'Pick ESP32 if...',
        points: [
          'Your project needs Wi-Fi dashboards, phone control, MQTT, or Bluetooth',
          'You are building a Diploma, B.Tech, or hackathon IoT mini-project',
          'You need faster dual-core speed, more memory, or 12-bit analog resolution',
        ],
        ctaLabel: 'Browse ESP32 & IoT Kits',
        ctaHref: '/kits/esp32-iot',
      },
    ],
    faqs: [
      {
        question: 'Can I reuse Arduino sensors with an ESP32 later?',
        answer:
          'Yes, most sensors such as DHT11, IR modules, OLED displays, and relays work with both boards. Check logic voltage: power 3.3V-capable sensors from 3.3V or add a 1kΩ + 2kΩ voltage divider on 5V output lines before connecting to ESP32 GPIOs.',
      },
      {
        question: 'Which board is easier to explain to science exhibition judges?',
        answer:
          'For Class 6–10 exhibitions, Arduino Uno is usually easier to explain clearly. For senior secondary and engineering evaluations where real-time telemetry or mobile control earns bonus marks, ESP32 stands out.',
      },
    ],
    relatedCategoryPaths: ['/kits/arduino', '/kits/esp32-iot', '/parts/microcontrollers'],
    relatedProductKeywords: ['arduino', 'uno', 'esp32', 'nodemcu'],
    cta: {
      heading: 'Ready to Start with Pre-Tested Hardware?',
      description:
        'Every CraftoLearn complete Project Kit ships bench-tested with pin-by-pin wiring, working code, and a 5-Step Learn guide — free delivery on orders of ₹999 and above.',
      primaryLabel: 'Explore Complete Kits',
      primaryHref: '/kits',
      secondaryLabel: 'Compare Microcontrollers',
      secondaryHref: '/parts/microcontrollers',
    },
  },
  {
    slug: 'science-exhibition-working-model-kits-india',
    path: '/guides/science-exhibition-working-model-kits-india',
    title: 'School Science Exhibition & ATL Working Model Kits Guide | CraftoLearn',
    h1: 'School Science Exhibition & ATL Working Model Kits Guide (India)',
    metaDescription:
      'Plan a winning Class 6–12, ATL, NCSC, or INSPIRE science exhibition working model. Compare difficulty, build time, safety rules & Viva preparation checklist.',
    keywords:
      'school science exhibition working model kits India, ATL tinkering lab projects, NCSC INSPIRE electronics project, viva preparation checklist, CraftoLearn',
    categoryLabel: 'Student Exhibition Guide',
    readTime: '7 min read',
    schemaType: 'Article',
    publishedDate: '2026-12-30',
    updatedDate: '2026-12-30',
    intro:
      'A strong science exhibition or Atal Tinkering Lab (ATL) project does two things well: it runs reliably during live judging hours, and the student can clearly explain the underlying principle during Viva questions. Use this guide to pick the right working model tier, avoid common safety mistakes, and prepare for judge Q&A.',
    tables: [
      {
        heading: 'Project Tier Comparison by Grade, Coding & Build Time',
        columns: ['Model Tier', 'Ideal Grades', 'Coding Required', 'Est. Build Time', 'What Judges Look For'],
        rows: [
          ['No-Code / Basic Circuit', 'Class 5–7', 'No', '1–2 hours', 'Clean layout, polarity understanding, clear real-world problem'],
          ['Arduino Sensor & Display', 'Class 7–10', 'Yes (simple sketch)', '2–4 hours', 'Live measurable output, calibration explanation, tidy breadboard'],
          ['Robotics & Motion Control', 'Class 8–12 / ATL', 'Yes (PWM & logic)', '4–6 hours', 'Repeatability on arena track, stable battery supply, motor driver reasoning'],
          ['ESP32 IoT & Smart Monitoring', 'Class 11–12 / NCSC / INSPIRE', 'Yes (Wi-Fi / logic)', '5–8 hours', 'Practical impact, live dashboard telemetry, fail-safe handling'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Battery, Relay & Courier Safety Rules for School Demos',
        paragraphs: [
          'School judges and exhibition coordinators immediately flag exposed mains wiring. Avoid switching 230V AC appliances through exposed breadboard relays in student halls — demonstrate automation safely using low-voltage DC lamps, LED strips, buzzers, or mini DC fans powered at 5V–12V.',
          'Also avoid loose unprotected Li-ion bare cells packed inside school bags. Use enclosed battery holders, regulated 5V power banks over USB, or proper protected battery packs with an accessible power switch so your demo stays safe during transit and presentation.',
        ],
        bullets: [
          'Label your VCC (5V/3.3V) and GND power rails clearly before presentation day.',
          'Carry 2–3 spare jumper wires and a backup battery pack inside your kit box.',
          'Tape or mount lightweight breadboards cleanly onto an acrylic, cardboard, or foam-board base.',
        ],
      },
    ],
    checklistTitle: 'Viva Preparation Checklist for Exhibition Day',
    checklist: [
      'State the real-world problem in one clear sentence before showing any code.',
      'Draw or point out the Input (sensor) -> Process (microcontroller) -> Output (actuator/display) flow.',
      'Know the exact operating voltage (5V vs 3.3V) and why resistors or motor drivers are needed.',
      'Explain one real limitation of your prototype and one upgrade you would add next.',
      'Test a cold power-on reset twice so you know how long initialization takes.',
    ],
    faqs: [
      {
        question: 'How many days before the exhibition should we order a working model kit?',
        answer:
          'Order at least 7–10 days before the event so you have 3–7 business days for courier delivery plus enough calm time to assemble, calibrate thresholds, and rehearse Viva answers.',
      },
      {
        question: 'Do CraftoLearn kits come ready-soldered or DIY?',
        answer:
          'Our kits are designed for hands-on, mostly solderless DIY assembly on breadboards and screw terminals so students genuinely build, wire, and understand every connection.',
      },
    ],
    relatedCategoryPaths: ['/kits/school-science-fair', '/kits/robotics', '/kits/arduino'],
    relatedProductKeywords: ['science', 'school', 'radar', 'robot', 'arduino', 'smart'],
    cta: {
      heading: 'Find an Exhibition-Ready Working Model Kit',
      description:
        'Every CraftoLearn project kit pairs bench-tested hardware with clear 5-Step Learn instructions and a QR-verified STEM certificate.',
      primaryLabel: 'View School & Fair Kits',
      primaryHref: '/kits/school-science-fair',
      secondaryLabel: 'Browse All Project Kits',
      secondaryHref: '/kits',
    },
  },
  {
    slug: 'esp32-iot-mini-project-kits-guide',
    path: '/guides/esp32-iot-mini-project-kits-guide',
    title: 'ESP32 IoT Mini-Project Kits Guide (Diploma & B.Tech) | CraftoLearn',
    h1: 'ESP32 IoT Mini-Project Kits Guide for Diploma & B.Tech Students',
    metaDescription:
      'Compare ESP32 IoT architectures, ADC1 vs ADC2 Wi-Fi conflicts, 1kΩ+2kΩ voltage dividers, and common-ground wiring rules for Diploma & B.Tech mini-projects.',
    keywords:
      'ESP32 IoT mini project kits guide India, Diploma B.Tech IoT project, ADC1 vs ADC2 Wi-Fi conflict, ESP32 5V voltage divider, CraftoLearn',
    categoryLabel: 'Engineering Technical Guide',
    readTime: '8 min read',
    schemaType: 'TechArticle',
    publishedDate: '2026-12-30',
    updatedDate: '2026-12-30',
    intro:
      'When diploma and B.Tech teams pick ESP32 for an IoT evaluation or hackathon, most debugging time goes not into the web UI, but into subtle electrical conflicts — ADC2 failing when Wi-Fi connects, brownout resets during relay clicks, and missing common grounds. This guide maps the three cleanest architectures and critical wiring rules.',
    tables: [
      {
        heading: 'ESP32 IoT Architecture Selection Table',
        columns: ['Architecture', 'Connectivity Needed', 'Strength', 'Best Mini-Project Fit'],
        rows: [
          ['Local SoftAP Web Dashboard', 'None (ESP32 creates its own Wi-Fi)', 'Works even with zero lab internet', 'Smart home demo, lab switch panel, viva demos'],
          ['OLED / LCD Local Telemetry + Alerts', 'Optional Wi-Fi sync', 'Immediate visual readout for evaluators', 'Air/water quality monitor, soil station, energy logger'],
          ['Station Mode Wi-Fi Control (HTTP/MQTT)', 'Campus Wi-Fi or phone hotspot', 'Remote monitoring & mobile dashboard', 'Automated irrigation, fleet/room telemetry, alerts'],
        ],
      },
      {
        heading: 'Critical ESP32 Wiring & Pin Safety Table',
        columns: ['Rule / Hazard', 'What Goes Wrong', 'Correct Engineering Fix'],
        rows: [
          ['ADC2 + Wi-Fi Conflict', 'analogRead() fails or locks once Wi-Fi starts', 'Always wire analog sensors (soil, MQ gas, LDR) to ADC1 pins (GPIO 32–39)'],
          ['5V Sensor Echo -> 3.3V GPIO', 'Gradual or instant GPIO pin damage', 'Use a 1kΩ + 2kΩ voltage divider to step 5V down to ~3.33V'],
          ['Missing Common Ground', 'Erratic sensor numbers or stuck relays', 'Connect external PSU GND directly to ESP32 GND rail'],
          ['Strapping Pins (GPIO 0, 2, 12, 15)', 'Board refuses to flash or boot-loops', 'Avoid driving boot-critical strapping pins high/low with heavy loads'],
          ['Relay / Motor Brownout', 'ESP32 reboots continuously on Wi-Fi TX', 'Power relays/motors from a separate regulated 5V rail with shared GND'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Reliable Viva Demo Strategy for Engineering Evaluations',
        paragraphs: [
          'Always test your ESP32 mini-project on a mobile hotspot backup before evaluation day — college lab Wi-Fi networks often block device-to-device traffic or require captive portals. Pairing a local SoftAP mode or crisp I2C OLED display guarantees your demo stays visually verifiable even if external internet drops.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Why does my soil moisture or MQ sensor stop reading when Wi-Fi turns on?',
        answer:
          'On the ESP32, the ADC2 peripheral is shared internally with the Wi-Fi radio. Move your analog sensor signal wire to an ADC1 pin such as GPIO 32, 33, 34, 35, 36 (VP), or 39 (VN).',
      },
      {
        question: 'Is an external voltage regulator better than powering motors from ESP32 VIN?',
        answer:
          'Yes. Motors and relay coils generate current spikes and inductive noise that trigger ESP32 brownout detectors. Use a separate regulated 5V/battery supply for actuators and connect grounds together.',
      },
    ],
    relatedCategoryPaths: ['/kits/esp32-iot', '/kits/engineering-projects', '/parts/sensors'],
    relatedProductKeywords: ['esp32', 'iot', 'relay', 'sensor', 'oled', 'dht'],
    cta: {
      heading: 'Build Your Mini-Project on Verified Hardware',
      description:
        'Explore pre-tested ESP32 IoT kits, engineering project bundles, and individual sensor modules dispatched across India.',
      primaryLabel: 'Browse ESP32 & IoT Kits',
      primaryHref: '/kits/esp32-iot',
      secondaryLabel: 'Shop Sensors & Modules',
      secondaryHref: '/parts/sensors',
    },
  },
  {
    slug: 'beginner-electronics-components-checklist-india',
    path: '/guides/beginner-electronics-components-checklist-india',
    title: 'Beginner Electronics Components Checklist Under ₹1,000 | CraftoLearn',
    h1: 'Beginner Electronics Components Checklist Under ₹1,000 (India)',
    metaDescription:
      'Essential Arduino starter components checklist under ₹1,000 in India: board, breadboard, M-M/M-F/F-F jumpers, LEDs, 220Ω resistors, HC-SR04, SG90 & data cable.',
    keywords:
      'beginner electronics components checklist India, Arduino components under 1000, breadboard jumper wires list, charge only vs data USB cable, CraftoLearn parts',
    categoryLabel: 'Starter Checklist',
    readTime: '5 min read',
    schemaType: 'Article',
    publishedDate: '2026-12-30',
    updatedDate: '2026-12-30',
    intro:
      'You do not need a bloated 100-piece box full of duplicates to start building real electronics projects. A smart starter toolkit under ₹1,000 covers lighting logic, distance sensing, servo motion, sound alerts, and clean solderless prototyping across a dozen student projects.',
    tables: [
      {
        heading: 'Essential Starter Electronics Checklist',
        columns: ['Component', 'Suggested Qty', 'Why You Need It', 'Common Beginner Mistake'],
        rows: [
          ['Arduino Uno or ESP32 DevKit', '1', 'Programmable brain for sensors and logic', 'Buying a board without confirming USB driver (CH340/CP2102)'],
          ['USB Data Cable', '1', 'Flashes code and powers board over PC', 'Using a charge-only phone cable (no COM port appears!)'],
          ['Solderless Breadboard (400/830 pt)', '1', 'Reusable no-solder circuit assembly', 'Confusing horizontal tie-strips with vertical power rails'],
          ['Jumper Wires (M-M, M-F, F-F)', '1 set each (10–20 pcs)', 'Connects boards, breadboards, and modules cleanly', 'Only buying Male-to-Male and getting stuck on sensor headers'],
          ['LEDs + 220Ω Resistors', '5–10 each', 'Safe status indicators and blinking experiments', 'Connecting an LED straight to 5V without a current-limiting resistor'],
          ['HC-SR04 Ultrasonic Sensor', '1', 'Measures distance for radar & obstacle rovers', 'Wiring 5V Echo straight to a 3.3V ESP32 pin without a divider'],
          ['SG90 9g Micro Servo', '1', 'Precise angle sweeps, gates & pan-tilt mounts', 'Forcing the servo horn by hand (can strip internal plastic gears)'],
          ['Active/Passive Buzzer', '1', 'Audio alerts for alarms & distance thresholds', 'Mixing up + / - polarity on active buzzers'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Two Cheap Checks That Save Hours of Debugging',
        paragraphs: [
          'First, verify your USB cable transfers data before blaming your microcontroller — many thin charging cables only connect 5V and GND wires, leaving the PC unable to detect any serial port.',
          'Second, if your project measures soil moisture for more than a day or two, understand the difference between exposed resistive soil probes (which corrode quickly in damp soil) and capacitive soil sensors (which resist electrolysis and last far longer in plant rigs).',
        ],
      },
    ],
    faqs: [
      {
        question: 'Can I order all starter components in a single shipment?',
        answer:
          'Yes. Add microcontrollers, sensors, motors, displays, and breadboards from /parts into one cart. Orders of ₹999 and above unlock free Pan-India delivery (₹49 flat shipping below ₹999).',
      },
      {
        question: 'Should beginners buy loose parts or a complete Project Kit first?',
        answer:
          'If you already have a specific custom build and wiring diagram, loose parts from /parts are ideal. If it is your first project, a complete Project Kit from /kits saves time and includes the guided 5-Step Learn code, wiring, and certificate.',
      },
    ],
    relatedCategoryPaths: ['/parts/microcontrollers', '/parts/breadboards-wires', '/parts/sensors'],
    relatedProductKeywords: ['breadboard', 'jumper', 'hc-sr04', 'sg90', 'resistor', 'arduino', 'buzzer'],
    cta: {
      heading: 'Stock Your Prototyping Desk Today',
      description:
        'Pick only the bench-tested parts you need — cross ₹999 in a single order for free Pan-India shipping.',
      primaryLabel: 'Shop All Spare Parts',
      primaryHref: '/parts',
      secondaryLabel: 'Breadboards & Wires',
      secondaryHref: '/parts/breadboards-wires',
    },
  },
];

export function getComparisonGuideBySlug(slug?: string | null): ComparisonGuideConfig | undefined {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return undefined;
  return SEO_COMPARISON_GUIDES.find((g) => g.slug === clean);
}

export function getRelevantComparisonGuidesForCategory(categoryPath?: string | null): ComparisonGuideConfig[] {
  const clean = String(categoryPath || '').trim().replace(/\/+$/, '');
  if (!clean) return [];
  const exact = SEO_COMPARISON_GUIDES.filter((g) => g.relatedCategoryPaths.includes(clean));
  if (exact.length > 0) return exact.slice(0, 3);
  if (clean.startsWith('/kits')) {
    return SEO_COMPARISON_GUIDES.filter((g) =>
      g.relatedCategoryPaths.some((p) => p.startsWith('/kits'))
    ).slice(0, 3);
  }
  if (clean.startsWith('/parts')) {
    return SEO_COMPARISON_GUIDES.filter((g) =>
      g.relatedCategoryPaths.some((p) => p.startsWith('/parts'))
    ).slice(0, 3);
  }
  return [];
}
