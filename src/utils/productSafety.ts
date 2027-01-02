import type { Product } from '../types';
import { getPrimarySeoCategory } from '../config/productDepth.js';
import { resolveCanonicalSlug } from '../config/slugAliases.js';
import { safeNumber, safeString } from './catalog.js';

export interface SafetyWarningItem {
  id: string;
  text: string;
}

/**
 * Generates honest, practical safety and handling notes derived solely from
 * the product's actual type, name, and category — never fabricating specs.
 */
export function getProductSafetyWarnings(
  product: Partial<Product> | null | undefined
): SafetyWarningItem[] {
  if (!product || typeof product !== 'object') {
    return [];
  }

  const isPart = product.productType === 'part' || product.product_type === 'part';
  const blob = `${safeString(product.name)} ${safeString(product.categoryName)} ${safeString(product.shortDescription)}`.toLowerCase();

  const warnings: SafetyWarningItem[] = [
    {
      id: 'low-voltage',
      text: 'Low-voltage electronics only (check pin voltage before powering). Never connect boards or modules directly to 230V AC mains.',
    },
    {
      id: 'power-off-wiring',
      text: 'Disconnect USB and battery power before changing jumper wires, sensors, or module connections to prevent short circuits.',
    },
  ];

  if (/\b(pump|water|plant|soil|watering|moisture)\b/.test(blob)) {
    warnings.push({
      id: 'water-electronics',
      text: 'Keep microcontroller boards, power rails, and wiring dry and away from water tubing. Never run the mini water pump dry.',
    });
  }

  if (/\b(relay)\b/.test(blob)) {
    warnings.push({
      id: 'relay-safety',
      text: 'High-voltage switching on relay terminals must only be done by qualified adults. For student builds, test relays with low-voltage DC loads only.',
    });
  }

  if (/\b(18650|li-ion|lithium|lipo|battery|buck|lm2596)\b/.test(blob)) {
    warnings.push({
      id: 'battery-polarity',
      text: 'Double-check positive (+) and negative (−) polarity before connecting batteries or buck converters. Avoid short-circuiting cell terminals.',
    });
  }

  if (/\b(mq2|mq-2|mq135|mq-135|gas|air quality)\b/.test(blob)) {
    warnings.push({
      id: 'gas-sensor-heat',
      text: 'Gas sensor heaters become warm during normal operation — avoid touching the metal mesh and use in a ventilated area. Educational demos only, not a certified safety alarm.',
    });
  }

  if (/\b(motor|servo|gear|stepper)\b/.test(blob)) {
    warnings.push({
      id: 'moving-parts',
      text: 'Keep fingers, hair, and loose wires clear of rotating shafts and servo arms. Do not stall motors under load to avoid overheating.',
    });
  }

  warnings.push({
    id: 'supervision',
    text: isPart
      ? 'Small electronic components can be a choking hazard. Recommended for ages 10+ with adult or teacher supervision.'
      : 'Contains small electronic parts. Recommended for Class 8–12 / student builders with adult or teacher supervision.',
  });

  return warnings;
}

const RELATED_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'kit', 'module', 'board', 'sensor', 'system',
  'smart', 'diy', 'stem', 'india', 'pack', 'set', 'pcs', 'piece', 'compatible',
  'development', 'microcontroller', 'electronic', 'electronics', 'component',
  'project', 'complete', 'model', 'beginner', 'student', 'tested', 'auto',
]);

const KIT_USE_CASE_PART_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  'smart-auto-plant-watering-system-kit': [
    'esp32', 'soil', 'moisture', 'relay', 'lm2596', 'buck', 'jumper', 'breadboard', '18650',
  ],
  'smart-ultrasonic-parking-assistant-arduino-uno': [
    'arduino-uno', 'hc-sr04', 'ultrasonic', 'buzzer', 'led', 'resistor', 'jumper', 'breadboard',
  ],
};

function extractUseCaseTokens(product: Partial<Product>): Set<string> {
  const raw = [
    safeString(product.name),
    safeString(product.slug),
    ...(Array.isArray(product.tags) ? product.tags.map((t) => safeString(t)) : []),
  ]
    .join(' ')
    .toLowerCase();
  const tokens = raw.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !RELATED_STOPWORDS.has(t));
  // Normalize closely related families
  const normalized = new Set<string>(tokens);
  if (/\bdht(11|22)\b|temperature|humidity/.test(raw)) normalized.add('fam:temp-humidity');
  if (/\b(mq2|mq-2|mq135|mq-135|gas|air)\b/.test(raw)) normalized.add('fam:gas');
  if (/\b(hc-sr04|ultrasonic|distance)\b/.test(raw)) normalized.add('fam:ultrasonic');
  if (/\b(soil|moisture|water|pump|plant)\b/.test(raw)) normalized.add('fam:irrigation');
  if (/\b(sg90|mg996r|servo)\b/.test(raw)) normalized.add('fam:servo');
  if (/\b(l298|l293|motor|driver|stepper|28byj48)\b/.test(raw)) normalized.add('fam:motor-drive');
  if (/\b(esp32|esp8266|nodemcu|wifi|wi-fi|bluetooth|iot)\b/.test(raw)) normalized.add('fam:iot-wifi');
  if (/\b(arduino|uno|nano|mega|pro-mini|atmega328p)\b/.test(raw)) normalized.add('fam:arduino');
  if (/\b(oled|ssd1306|lcd|16x2|7-segment|display)\b/.test(raw)) normalized.add('fam:display');
  if (/\b(breadboard|jumper|resistor|button|led|rgb)\b/.test(raw)) normalized.add('fam:proto');
  return normalized;
}

/**
 * Selects related published products excluding the current product.
 * - For parts: primary category FIRST, then shared use-case/tag family, then in-stock status.
 * - For kits: prioritizes other kits + relevant BOM/use-case parts (never random/cheapest fallbacks).
 */
export function getRelatedProducts(
  currentProduct: Partial<Product> | null | undefined,
  allProducts: Product[],
  limit = 4
): Product[] {
  if (!currentProduct || !Array.isArray(allProducts) || allProducts.length === 0) {
    return [];
  }

  const currentId = safeString(currentProduct.id);
  const currentSlugRaw = safeString(currentProduct.slug).toLowerCase();
  const currentCanonicalSlug = currentSlugRaw
    ? resolveCanonicalSlug('product', currentSlugRaw).toLowerCase()
    : '';
  const currentType =
    currentProduct.productType === 'part' || currentProduct.product_type === 'part'
      ? 'part'
      : 'kit';
  const currentPrimaryCat = getPrimarySeoCategory(currentProduct, currentType)?.slug || '';
  const currentRawCat = safeString(currentProduct.categoryName).trim().toLowerCase();
  const currentTokens = extractUseCaseTokens(currentProduct);
  const currentTagSet = new Set(
    (Array.isArray(currentProduct.tags) ? currentProduct.tags : [])
      .map((t) => safeString(t).trim().toLowerCase())
      .filter((t) => t.length >= 2)
  );
  const kitBomHints =
    currentType === 'kit' ? KIT_USE_CASE_PART_KEYWORDS[currentCanonicalSlug] || [] : [];

  const candidates = allProducts.filter((p) => {
    if (!p || typeof p !== 'object') return false;
    if (p.status && p.status !== 'published') return false;
    if (currentId && p.id === currentId) return false;
    const pSlugRaw = safeString(p.slug).toLowerCase();
    const pCanonical = pSlugRaw ? resolveCanonicalSlug('product', pSlugRaw).toLowerCase() : '';
    if (currentSlugRaw && pSlugRaw === currentSlugRaw) return false;
    if (currentCanonicalSlug && pCanonical === currentCanonicalSlug) return false;
    return true;
  });

  const score = (p: Product): number => {
    const pType = p.productType === 'part' || p.product_type === 'part' ? 'part' : 'kit';
    const pSlugRaw = safeString(p.slug).toLowerCase();
    const pCanonical = pSlugRaw ? resolveCanonicalSlug('product', pSlugRaw).toLowerCase() : '';
    const pPrimaryCat = getPrimarySeoCategory(p, pType)?.slug || '';
    const pRawCat = safeString(p.categoryName).trim().toLowerCase();
    const pTokens = extractUseCaseTokens(p);
    const pBlob = `${safeString(p.name)} ${pCanonical}`.toLowerCase();

    let sharedFamily = 0;
    for (const tok of currentTokens) {
      if (tok.startsWith('fam:') && pTokens.has(tok)) sharedFamily += 1;
    }
    let sharedTags = 0;
    if (currentTagSet.size > 0 && Array.isArray(p.tags)) {
      for (const t of p.tags) {
        if (currentTagSet.has(safeString(t).trim().toLowerCase())) sharedTags += 1;
      }
    }

    let s = 0;
    if (currentType === 'kit') {
      // Kits should relate sensibly: companion kit first, then matched BOM/use-case parts
      if (pType === 'kit') {
        s += 40;
      } else {
        const bomHitIdx = kitBomHints.findIndex((kw) => pBlob.includes(kw));
        if (bomHitIdx >= 0) {
          s += 28 - Math.min(bomHitIdx, 8);
        } else if (sharedFamily > 0) {
          s += 16 + Math.min(sharedFamily * 3, 9);
        }
      }
    } else {
      // Parts: primary category FIRST, then use-case/tags, then type
      const samePrimaryCat =
        (Boolean(currentPrimaryCat) && pPrimaryCat === currentPrimaryCat) ||
        (!currentPrimaryCat && Boolean(currentRawCat) && pRawCat === currentRawCat);
      if (samePrimaryCat) s += 30;
      if (sharedFamily > 0) s += Math.min(sharedFamily * 6, 12);
      if (sharedTags > 0) s += Math.min(sharedTags * 4, 8);
      if (pType === currentType) s += 6;
    }

    if (safeNumber(p.stock, 0) > 0) s += 3;
    if (p.featured) s += 1;
    return s;
  };

  return [...candidates]
    .sort((a, b) => {
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      // Tie-break by name for deterministic relevance (never cheapest-part fallback)
      const nameCmp = safeString(a.name).localeCompare(safeString(b.name));
      if (nameCmp !== 0) return nameCmp;
      return safeNumber(a.price, 0) - safeNumber(b.price, 0);
    })
    .slice(0, Math.max(0, limit));
}
