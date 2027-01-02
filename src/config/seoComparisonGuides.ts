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

export interface ComparisonGuideVivaItem {
  concept: string;
  question: string;
  answer: string;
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
  limitations?: readonly string[];
  vivaQuestions?: readonly ComparisonGuideVivaItem[];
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
    title: 'Arduino Uno vs ESP32: Best Board & Kit (India) | CraftoLearn',
    h1: 'Arduino Uno vs ESP32: Which Kit Should You Buy in India?',
    metaDescription:
      'Compare Arduino Uno R3 (₹399), ESP32 NodeMCU (₹499) & Mega 2560 (₹1,299) on 5V vs 3.3V logic, Wi-Fi/BLE, ADC pins, safety limits & student fit in India.',
    keywords:
      'Arduino Uno vs ESP32 India, which kit to buy for students, Arduino Uno R3 399, ESP32 NodeMCU 499, Arduino Mega 2560 1299, 5V vs 3.3V microcontroller safety',
    categoryLabel: 'Uno vs ESP32 Guide',
    readTime: '7 min read',
    schemaType: 'TechArticle',
    publishedDate: '2026-12-30',
    updatedDate: '2027-01-01',
    intro:
      'Choosing between an Arduino Uno R3 (₹399), an ESP32 NodeMCU (₹499), or an Arduino Mega 2560 (₹1,299) is the most common decision for Indian school students, Atal Tinkering Lab (ATL) teams, diploma students, and first-year engineers. All three program inside the Arduino IDE, yet they differ sharply in operating voltage, wireless features, pin safety, memory, and project fit.',
    tables: [
      {
        heading: 'Side-by-Side Technical & Student Comparison',
        caption: 'Current CraftoLearn standalone board prices listed in ₹; shipping is ₹49 flat pan-India (free on orders of ₹999+).',
        columns: ['Feature', 'Arduino Uno R3 (₹399)', 'ESP32 NodeMCU (₹499)', 'Arduino Mega 2560 (₹1,299)'],
        rows: [
          ['Logic & GPIO Voltage', '5V TTL (forgiving with standard sensors)', '3.3V ONLY (5V on GPIO can damage board)', '5V TTL (direct match for 5V shields/sensors)'],
          ['Wi-Fi & Bluetooth', 'None built-in', 'Built-in Wi-Fi (802.11 b/g/n) & Bluetooth/BLE', 'None built-in'],
          ['Processor & Memory', '16 MHz 8-bit, 2 KB SRAM, 32 KB Flash', '240 MHz 32-bit dual-core, 520 KB SRAM, 4 MB Flash', '16 MHz 8-bit, 8 KB SRAM, 256 KB Flash'],
          ['Digital / Analog Pins', '14 digital, 6 analog (10-bit)', '30+ GPIOs, ADC1 + ADC2 (12-bit)', '54 digital, 16 analog (10-bit)'],
          ['Beginner Safety', 'Very high — easy breadboard wiring', 'Moderate — needs divider for 5V Echo pins', 'High — roomy pinout for large builds'],
          ['Typical Student Level', 'Class 6–10 & first-time kits', 'Class 11–12, Diploma, B.Tech & IoT', 'Multi-sensor robotics, CNC & mega rigs'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Critical 5V Damage Warning for ESP32 Builders',
        paragraphs: [
          'The most frequent hardware failure beginners encounter when upgrading from Arduino Uno to ESP32 is connecting a 5V sensor output directly into a 3.3V ESP32 GPIO pin. Modules like the HC-SR04 ultrasonic sensor output 5V on their Echo pin when powered from VIN.',
          'Whenever you interface a 5V output pin with an ESP32 input, place a two-resistor voltage divider (1kΩ between Echo and GPIO, and 2kΩ from GPIO to GND) to step 5V down safely to roughly 3.33V.',
        ],
      },
      {
        heading: 'When Arduino IDE Works Better on Each Board',
        paragraphs: [
          'Arduino Uno R3 and Mega 2560 work out of the box with zero extra board manager URLs and match almost every CBSE/ICSE and beginner tutorial. ESP32 requires installing the Espressif board package in Arduino IDE plus checking the USB-to-serial driver (CP2102 or CH340) and holding BOOT during flashing on some modules.',
        ],
      },
      {
        heading: 'How to Pair Boards with Real Project Kits',
        paragraphs: [
          'If you want a complete working build with matched sensors, wiring, and 5-Step Learn guide instead of buying loose parts, our Smart Auto Plant Watering System Kit (₹999, free shipping) and Smart Ultrasonic Parking Assistant Kit (₹1,199, free shipping) both run on Arduino Uno — making them beginner-safe and easy to present in school or ATL evaluations.',
        ],
      },
    ],
    limitations: [
      'Arduino Uno R3 has no built-in Wi-Fi or Bluetooth and only 2 KB SRAM — unsuitable for live web dashboards, heavy graphics buffers, or large JSON payloads.',
      'ESP32 GPIOs are strictly 3.3V tolerant; direct 5V sensor outputs can permanently damage pins without a voltage divider.',
      'On ESP32, ADC2 pins cannot be used for analogRead() while Wi-Fi is active — always connect soil, gas, or LDR sensors to ADC1 (GPIO 32–39).',
      'ESP32 Wi-Fi transmit spikes can cause brownout resets if powered from weak USB hubs or shared directly with motors/relays.',
      'CraftoLearn is a new store: standalone part listings show the exact part being sold.',
    ],
    decisionCards: [
      {
        title: 'Pick Arduino Uno R3 (₹399) if...',
        points: [
          'This is your very first electronics, sensor, or robotics project',
          'You are building an offline parking sensor, auto plant watering rig, or Class 6–10 science fair model',
          'You want direct 5V sensor plug-and-play without voltage dividers',
        ],
        ctaLabel: 'Browse Arduino Kits',
        ctaHref: '/kits/arduino',
      },
      {
        title: 'Pick ESP32 NodeMCU (₹499) if...',
        points: [
          'Your project needs Wi-Fi dashboards, phone control, MQTT, or Bluetooth',
          'You are building a Diploma, B.Tech, or hackathon IoT mini-project',
          'You need faster dual-core speed, more memory, or 12-bit analog resolution',
        ],
        ctaLabel: 'Shop Microcontrollers',
        ctaHref: '/parts/microcontrollers',
      },
    ],
    faqs: [
      {
        question: 'Can I reuse Arduino sensors with an ESP32 later?',
        answer:
          'Yes, most sensors such as DHT11, IR modules, OLED displays, and relays work with both boards. Check logic voltage first: power 3.3V-capable sensors from 3.3V or add a 1kΩ + 2kΩ voltage divider on 5V output lines before connecting to ESP32 GPIOs.',
      },
      {
        question: 'Which board is easier to explain to science exhibition judges?',
        answer:
          'For Class 6–10 exhibitions, Arduino Uno R3 is usually easier to wire and explain clearly. For senior secondary and engineering evaluations where real-time Wi-Fi telemetry or mobile control is required, ESP32 stands out.',
      },
      {
        question: 'Does CraftoLearn offer Cash on Delivery (COD) for boards and kits?',
        answer:
          'No. CraftoLearn accepts Instant UPI only (no COD). Pan-India shipping is ₹49 flat below ₹999 and free on orders of ₹999 and above, with dispatch in 1–2 business days and delivery in 3–7 business days.',
      },
      {
        question: 'What if a board arrives damaged or dead on arrival?',
        answer:
          'Every board is bench-tested before dispatch and covered by CraftoLearn’s 7-day DOA replacement policy for verified defective-on-arrival hardware.',
      },
    ],
    relatedCategoryPaths: ['/kits/arduino', '/parts/microcontrollers', '/parts/sensors'],
    relatedProductKeywords: ['arduino', 'uno', 'esp32', 'mega', 'nodemcu'],
    cta: {
      heading: 'Ready to Start with Pre-Tested Hardware?',
      description:
        'Pick a standalone board from ₹399 or a complete Arduino Project Kit with 5-Step Learn guide — ₹49 flat pan-India shipping, free on orders of ₹999 and above.',
      primaryLabel: 'Explore Complete Kits',
      primaryHref: '/kits',
      secondaryLabel: 'Compare Microcontrollers',
      secondaryHref: '/parts/microcontrollers',
    },
  },
  {
    slug: 'smart-auto-plant-watering-science-exhibition-guide',
    path: '/guides/smart-auto-plant-watering-science-exhibition-guide',
    title: 'Auto Plant Watering Science Exhibition Guide & Viva | CraftoLearn',
    h1: 'Smart Auto Plant Watering System: Science Exhibition Guide & Viva Q&A',
    metaDescription:
      'Build an ESP32 auto plant watering model for Class 6–12 & ATL exhibitions. Wiring overview, soil threshold logic, honest limitations & judge viva Q&A.',
    keywords:
      'automatic plant watering system science exhibition, ESP32 plant watering viva questions, soil moisture sensor project India, ATL lab irrigation model, Smart Auto Plant Watering System kit',
    categoryLabel: 'Plant Watering Guide',
    readTime: '8 min read',
    schemaType: 'Article',
    publishedDate: '2027-01-01',
    updatedDate: '2027-01-01',
    intro:
      'An automatic plant watering system is one of the most relatable, judge-friendly working models for Class 6–12 science fairs, Atal Tinkering Lab (ATL) showcases, NCSC, and INSPIRE Awards. Instead of watering on a blind timer, it reads real soil moisture continuously and turns a mini DC pump on only when the soil drops below your calibrated dry threshold.',
    tables: [
      {
        heading: 'Control Methods Compared for Exhibition Models',
        columns: ['Method', 'How It Decides to Water', 'Strength', 'Key Trade-off'],
        rows: [
          ['Manual Watering', 'Human checks soil visually', 'Zero electronics needed', 'Easy to over- or under-water during travel'],
          ['Timer-Based Irrigation', 'Waters every N hours blindly', 'Simple fixed schedule', 'Wastes water when soil is already wet or after rain'],
          ['Soil Moisture Threshold (Kit)', 'Sensor triggers relay/pump when dry', 'Closed-loop feedback; easy to demonstrate live', 'Threshold needs calibration per soil type and pot size'],
          ['Hysteresis Band (Recommended)', 'Pump ON below dry limit, OFF above wet limit', 'Stops rapid relay clicking near boundary', 'Requires two calibrated readings in code'],
        ],
      },
      {
        heading: 'Soil Moisture Sensor Options Explained',
        columns: ['Probe Type', 'Sensing Principle', 'Exhibition Suitability', 'Durability Note'],
        rows: [
          ['Resistive Fork Probe', 'Measures electrical resistance between two copper pads', 'Easy & low-cost for short demos and school fairs', 'Prone to electrolysis/corrosion if left powered continuously in wet soil'],
          ['Capacitive Probe', 'Measures dielectric change through insulated PCB', 'Better for multi-week continuous garden tests', 'Resists corrosion better, though top electronics still must stay dry'],
        ],
      },
    ],
    sections: [
      {
        heading: 'How to Demo It Reliably in Front of Exhibition Judges',
        paragraphs: [
          'Bring two small cups or pots to your table: one filled with dry soil (or dry tissue around the probe) and one lightly damp pot. Move the soil probe between dry and damp soil to trigger the pump cleanly on demand — never dump water near the ESP32 board or breadboard.',
          'Add a 2–3 second watering pulse followed by a short soak pause inside your sketch. Real soil takes several seconds to absorb water; without a soak delay, a fast loop can overfill a small exhibition cup before the sensor notices the moisture change.',
        ],
        bullets: [
          'Mount the ESP32 board, relay, and power rails slightly elevated or on a dry side panel away from tubing.',
          'Keep ESP32 GPIO signals at 3.3V — if any sensor module outputs 5V, use a 1kΩ + 2kΩ voltage divider before the ESP32 input pin.',
          'Keep the water reservoir lower than the spout tip when off so gravity cannot siphon water continuously.',
          'Test the pump submerged in clean water first — never run a mini submersible pump dry.',
          'Carry a spare towel, dry tissue, and extra jumper wires for quick exhibition-day resets.',
        ],
      },
    ],
    limitations: [
      'Educational prototype only — not designed for unattended outdoor, terrace, or commercial farm irrigation.',
      'Exposed resistive soil probes corrode over time if left continuously powered in damp soil; reading periodically reduces wear.',
      'Submersible mini DC pumps must never run dry and should use a clean water container placed below the outlet level to avoid siphoning.',
      'Keep all electronics, breadboards, and USB cables completely dry. Low-voltage DC loads only — do not wire 230V AC pumps on a student breadboard.',
      'Sensor raw analog values shift with soil compaction, salt/fertilizer content, and probe depth, so you must calibrate thresholds on your actual pot.',
    ],
    vivaQuestions: [
      {
        concept: 'Working Principle',
        question: 'What type of system is an automatic plant watering model — open-loop or closed-loop?',
        answer:
          'It is a closed-loop feedback system. The soil moisture sensor measures the actual soil condition (feedback), the ESP32 compares it against a set threshold, and the relay/pump acts only until the soil returns above the wet threshold.',
      },
      {
        concept: 'Electronics Safety',
        question: 'Why do we use a relay module instead of connecting the water pump straight to an ESP32 pin?',
        answer:
          'An ESP32 GPIO pin operates at 3.3V and safely sources only a small signal current (around 12 mA recommended), which is far less than a DC water pump requires. A relay acts as an electrically isolated switch so the low-current ESP32 signal safely controls the pump’s separate power supply.',
      },
      {
        concept: 'Software Logic',
        question: 'What is hysteresis and why does it help this project?',
        answer:
          'Hysteresis uses two separate thresholds — turning the pump ON when soil is very dry and OFF only after soil is sufficiently damp. Without it, a reading hovering around one single number would rapidly chatter the relay on and off.',
      },
      {
        concept: 'Honest Engineering',
        question: 'What is one limitation of your prototype and how would you improve it?',
        answer:
          'A resistive probe slowly corrodes in damp soil, and a simple threshold does not account for rainfall. A real-world upgrade would use a capacitive corrosion-resistant sensor, a weather-sealed enclosure, a low-water tank level cutoff, and cloud alert logging over the included ESP32 Wi-Fi.',
      },
      {
        concept: 'Calibration',
        question: 'Why can’t we use the exact same threshold number for sand, cocopeat, and garden soil?',
        answer:
          'Different soils hold water and conduct electricity differently. Recording Serial Monitor values in dry and freshly watered soil lets you tune the threshold specifically for the soil in your pot.',
      },
    ],
    checklistTitle: 'Exhibition Day Setup Checklist',
    checklist: [
      'Record your dry-soil and wet-soil Serial Monitor readings on an index card for judges.',
      'Tape the outlet water tube securely to the rim of the demo pot before powering on.',
      'Disconnect USB and battery power before adjusting any jumper wire or relay screw terminal.',
      'Verify there is enough clean water in the reservoir so the mini pump stays submerged.',
      'Rehearse the Input (soil probe) → Process (ESP32) → Output (relay + pump) flow in 30 seconds.',
    ],
    faqs: [
      {
        question: 'Is the ESP32 included in the Smart Auto Plant Watering System Kit?',
        answer:
          'Yes. The ESP32 development board (3.3V logic with Wi-Fi and Bluetooth) is included in the Smart Auto Plant Watering System Kit (₹999, free pan-India shipping) alongside the soil moisture sensor, mini DC pump, tubing, relay/switching stage, jumper wires, and 5-Step Learn guide. Plan for 1–2 business days dispatch plus 3–7 business days delivery before your event.',
      },
      {
        question: 'Should I use a 230V AC pump for better water flow at my school exhibition?',
        answer:
          'No. School exhibitions and student desks should strictly use low-voltage DC pumps powered through a dedicated low-voltage supply, with adult or teacher supervision.',
      },
      {
        question: 'What payment and return policies apply when ordering this kit?',
        answer:
          'CraftoLearn accepts Instant UPI only (no COD). Orders of ₹999 and above ship free across India (₹49 flat below ₹999), and eligible dead-on-arrival components are covered by our 7-day DOA replacement policy.',
      },
    ],
    relatedCategoryPaths: ['/kits/esp32-iot', '/kits/school-science-fair', '/parts/sensors', '/parts/motors-drivers'],
    relatedProductKeywords: ['plant', 'watering', 'auto plant', 'soil', 'moisture', 'relay', 'esp32'],
    cta: {
      heading: 'Build the Smart Auto Plant Watering Kit',
      description:
        'Bench-tested ESP32 hardware (ESP32 included) with 5-Step Learn wiring, working code, and viva notes — ₹999 with free pan-India delivery (Instant UPI only, 7-day DOA).',
      primaryLabel: 'View ESP32 & IoT Kits',
      primaryHref: '/kits/esp32-iot',
      secondaryLabel: 'Shop Sensors & Relays',
      secondaryHref: '/parts/sensors',
    },
  },
  {
    slug: 'ultrasonic-parking-assistant-guide-arduino-uno',
    path: '/guides/ultrasonic-parking-assistant-guide-arduino-uno',
    title: 'Arduino Ultrasonic Parking Sensor Guide (HC-SR04) | CraftoLearn',
    h1: 'Ultrasonic Parking Sensor Guide with Arduino Uno & HC-SR04',
    metaDescription:
      'Build & calibrate an Arduino Uno ultrasonic parking assistant using HC-SR04. Distance-zone table, pulse formula, mounting tips, limitations & FAQs.',
    keywords:
      'ultrasonic parking sensor Arduino Uno, HC-SR04 distance formula cm, reverse parking assistant project India, parking sensor science fair model, CraftoLearn parking kit',
    categoryLabel: 'Parking Sensor Guide',
    readTime: '7 min read',
    schemaType: 'TechArticle',
    publishedDate: '2027-01-01',
    updatedDate: '2027-01-01',
    intro:
      'An ultrasonic parking assistant turns invisible sound waves into clear visual and audio distance warnings — making it an ideal hands-on project for Class 7–12 students, ATL labs, and first-year engineering demos. Using an Arduino Uno R3 and an HC-SR04 sensor, you measure echo time in microseconds and convert it into live centimetres.',
    tables: [
      {
        heading: 'Recommended Alert Zones for a Table-Top Parking Model',
        caption: 'You can tune these centimetre bands in your sketch to fit a toy car track, garage wall, or exhibition booth.',
        columns: ['Measured Distance', 'Zone Status', 'LED / Visual Cue', 'Buzzer Cadence'],
        rows: [
          ['> 30 cm', 'Safe / Clear', 'Green LED ON', 'Silent'],
          ['15–30 cm', 'Caution', 'Yellow LED ON', 'Slow intermittent beep'],
          ['5–15 cm', 'Stop / Close', 'Red LED ON', 'Fast warning beep'],
          ['< 5 cm (near blind zone)', 'Too Close', 'Red LED flashing', 'Steady alert (note HC-SR04 ~2 cm minimum)'],
        ],
      },
      {
        heading: 'HC-SR04 Distance Formula & Timing Breakdown',
        columns: ['Variable', 'Meaning', 'Typical Value / Formula'],
        rows: [
          ['Speed of Sound', 'Acoustic speed in room-temperature air (~20°C)', '≈ 343 m/s (0.0343 cm/µs)'],
          ['Round-Trip Echo Time', 'pulseIn(ECHO_PIN, HIGH) duration', 'Measured in microseconds (µs)'],
          ['One-Way Distance (cm)', 'Divide round-trip path by 2', 'distance_cm = (echo_us × 0.0343) / 2'],
          ['Practical Trigger Interval', 'Wait between pings to prevent false echoes', '≥ 60 ms between trigger pulses'],
        ],
      },
    ],
    sections: [
      {
        heading: 'Mounting & Calibration Tips for Stable Readings',
        paragraphs: [
          'The HC-SR04 emits a roughly 15° ultrasonic cone. Point it squarely at a flat, rigid test target such as cardboard or acrylic during calibration — soft fabric, angled plastic bumpers, or small curved objects scatter echoes and produce noisy jumps.',
          'Take a median or moving average of 3–5 readings in code to smooth occasional spikes, and set a timeout on pulseIn() (for example 25000 µs) so an open room without a nearby wall does not stall your loop.',
        ],
        bullets: [
          'Always trigger with a clean 10 µs HIGH pulse and wait ~60 ms before the next ping.',
          'If moving this circuit from Arduino Uno (5V) to ESP32 (3.3V), put a 1kΩ + 2kΩ voltage divider on the Echo pin.',
          'Keep the ultrasonic transducers uncovered and unobstructed — tape or hot glue on the mesh blocks readings.',
        ],
      },
    ],
    limitations: [
      'Educational scale model only — NOT waterproof, weatherproof, or certified for real automotive reverse-parking safety.',
      'Minimum reliable blind zone is roughly 2 cm; targets closer than 2 cm return unstable or zero readings.',
      'Soft cloth, foam, heavily angled surfaces, and thin rods absorb or deflect ultrasonic waves away from the receiver.',
      'Speed of sound shifts slightly with air temperature and drafts, causing small accuracy drift across hot or cold rooms.',
      'Powered at 5V, HC-SR04 Echo outputs 5V — safe on Arduino Uno R3, but requires a voltage divider on 3.3V boards like ESP32.',
    ],
    vivaQuestions: [
      {
        concept: 'Physics Principle',
        question: 'Why do we divide the calculated ultrasonic distance by 2?',
        answer:
          'The Echo pulse measures the total time for the 40 kHz sound burst to travel from the sensor to the obstacle and bounce back. Dividing by 2 gives the one-way distance to the object.',
      },
      {
        concept: 'Sensor Physics',
        question: 'Why can the HC-SR04 sometimes miss a slanted object or a woollen sweater?',
        answer:
          'Flat hard surfaces reflect sound cleanly back into the receiver transducer. Angled surfaces reflect the wave away like a mirror, while soft porous fabrics absorb sound energy.',
      },
      {
        concept: 'Hardware Interfacing',
        question: 'Why do we add a 220Ω resistor in series with each indicator LED?',
        answer:
          'A series resistor limits current flowing through the LED so it stays within safe ratings and protects the Arduino output pin from overcurrent.',
      },
    ],
    faqs: [
      {
        question: 'Can I use the Smart Ultrasonic Parking Assistant Kit with zero prior coding experience?',
        answer:
          'Yes. The complete kit (₹1,199, free pan-India shipping) includes bench-tested hardware plus our 5-Step Learn guide with pin-by-pin wiring, commented Arduino code, and troubleshooting tips.',
      },
      {
        question: 'Does the HC-SR04 work on a real car bumper in the rain?',
        answer:
          'No. Standard HC-SR04 modules have exposed non-waterproof transducers and are strictly for indoor educational models, robots, and science exhibitions.',
      },
      {
        question: 'Do I need level shifting or a voltage divider for HC-SR04 with Arduino Uno?',
        answer:
          'No. Arduino Uno R3 uses 5V logic, so the HC-SR04 Echo pin connects directly to the Uno without any level shifting. A 1kΩ + 2kΩ voltage divider on Echo is only needed when using 3.3V boards like ESP32 or Raspberry Pi Pico.',
      },
      {
        question: 'Can I buy just the HC-SR04 sensor or Arduino Uno R3 separately?',
        answer:
          'Yes. Add standalone Arduino Uno R3 (₹399), HC-SR04 ultrasonic sensors, buzzers, LEDs, or jumper wires from /parts. Orders of ₹999 and above ship free across India (₹49 flat below ₹999).',
      },
    ],
    relatedCategoryPaths: ['/kits/arduino', '/kits/school-science-fair', '/parts/sensors', '/parts/microcontrollers'],
    relatedProductKeywords: ['parking', 'ultrasonic', 'parking assistant', 'hc-sr04', 'buzzer', 'arduino', 'uno'],
    cta: {
      heading: 'Build the Ultrasonic Parking Assistant',
      description:
        'Start with the complete bench-tested Arduino kit (₹1,199, free shipping) or pick spare HC-SR04 sensors & boards from /parts.',
      primaryLabel: 'Browse Arduino Kits',
      primaryHref: '/kits/arduino',
      secondaryLabel: 'Shop Sensors',
      secondaryHref: '/parts/sensors',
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
    categoryLabel: 'Exhibition Kits Guide',
    readTime: '7 min read',
    schemaType: 'Article',
    publishedDate: '2026-12-30',
    updatedDate: '2027-01-01',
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
          'Order at least 7–10 days before the event so you have 1–2 business days for dispatch and 3–7 business days for courier delivery plus enough calm time to assemble, calibrate thresholds, and rehearse Viva answers.',
      },
      {
        question: 'Do CraftoLearn kits come ready-soldered or DIY?',
        answer:
          'Our kits are designed for hands-on, mostly solderless DIY assembly on breadboards and screw terminals so students genuinely build, wire, and understand every connection.',
      },
    ],
    relatedCategoryPaths: ['/kits/school-science-fair', '/kits/arduino', '/parts/sensors'],
    relatedProductKeywords: ['exhibition', 'science', 'fair', 'smart', 'arduino'],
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
    categoryLabel: 'ESP32 IoT Guide',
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
    relatedCategoryPaths: ['/kits/engineering-projects', '/parts/microcontrollers', '/parts/sensors'],
    relatedProductKeywords: ['esp32', 'relay', 'sensor', 'oled', 'dht'],
    cta: {
      heading: 'Build Your Mini-Project on Verified Hardware',
      description:
        'Explore pre-tested ESP32 boards, sensors, displays, and relays dispatched across India — free shipping on orders of ₹999+.',
      primaryLabel: 'Shop Microcontrollers',
      primaryHref: '/parts/microcontrollers',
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

export interface GuideMatchProductLike {
  slug?: string | null;
  name?: string | null;
  category?: string | null;
  categoryName?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  stock?: number | null;
  status?: string | null;
}

/**
 * Returns ONLY published, strictly in-stock (stock > 0) products relevant to a guide,
 * ranked by keyword hits in product name/slug first.
 */
export function matchInStockGuideProducts<T extends GuideMatchProductLike>(
  products: readonly T[],
  guide: ComparisonGuideConfig,
  limit = 6
): T[] {
  if (!Array.isArray(products) || products.length === 0) return [];
  const kws = guide.relatedProductKeywords
    .map((k) => String(k || '').trim().toLowerCase())
    .filter(Boolean);
  if (kws.length === 0) return [];

  const scored: Array<{ item: T; score: number }> = [];
  for (const p of products) {
    if (!p || !String(p.slug || '').trim()) continue;
    if (p.status && p.status !== 'published') continue;
    const stockVal = typeof p.stock === 'number' && Number.isFinite(p.stock) ? p.stock : 0;
    if (stockVal <= 0) continue;

    const nameBlob = `${p.name || ''} ${p.slug || ''}`.toLowerCase();
    const bodyBlob = `${p.categoryName || p.category || ''} ${p.shortDescription || ''} ${p.description || ''}`.toLowerCase();
    let score = 0;
    kws.forEach((kw, idx) => {
      const nameWeight = idx < 3 ? 6 : 3;
      if (nameBlob.includes(kw)) {
        score += nameWeight;
      } else if (bodyBlob.includes(kw)) {
        score += 1;
      }
    });
    if (score > 0) {
      scored.push({ item: p, score });
    }
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.item.name || '').localeCompare(String(b.item.name || ''));
    })
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.item);
}

/**
 * Selects the most relevant comparison/build guides for a specific product page
 * (both client ProductDetailPage and server SSR fallback HTML), prioritizing exact
 * product-name keyword matches over generic category overlap.
 */
export function getRelevantComparisonGuidesForProduct(
  product: GuideMatchProductLike | null | undefined,
  categoryPath?: string | null,
  limit = 2
): ComparisonGuideConfig[] {
  const cleanCat = String(categoryPath || '').trim().replace(/\/+$/, '');
  if (!product) {
    return getRelevantComparisonGuidesForCategory(cleanCat).slice(0, Math.max(0, limit));
  }

  const nameBlob = `${product.name || ''} ${product.slug || ''}`.toLowerCase();
  const bodyBlob = `${product.categoryName || product.category || ''} ${product.shortDescription || ''} ${product.description || ''}`.toLowerCase();

  const scored = SEO_COMPARISON_GUIDES.map((guide) => {
    let score = 0;
    if (cleanCat && guide.relatedCategoryPaths.includes(cleanCat)) {
      score += 3;
    }
    guide.relatedProductKeywords.forEach((rawKw, idx) => {
      const kw = rawKw.trim().toLowerCase();
      if (!kw) return;
      const nameWeight = idx < 3 ? 7 : 3;
      if (nameBlob.includes(kw)) {
        score += nameWeight;
      } else if (bodyBlob.includes(kw)) {
        score += 1;
      }
    });
    return { guide, score };
  }).filter((entry) => entry.score > 0);

  if (scored.length === 0) {
    return getRelevantComparisonGuidesForCategory(cleanCat).slice(0, Math.max(0, limit));
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.guide);
}
