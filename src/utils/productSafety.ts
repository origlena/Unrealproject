import type { Product } from '../types';
import { safeNumber, safeString } from './catalog';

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

/**
 * Selects related published products excluding the current product, prioritizing
 * the same productType and category, then in-stock availability.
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
  const currentSlug = safeString(currentProduct.slug).toLowerCase();
  const currentType =
    currentProduct.productType === 'part' || currentProduct.product_type === 'part'
      ? 'part'
      : 'kit';
  const currentCategory = safeString(currentProduct.categoryName).trim().toLowerCase();

  const candidates = allProducts.filter((p) => {
    if (!p || typeof p !== 'object') return false;
    if (p.status && p.status !== 'published') return false;
    if (currentId && p.id === currentId) return false;
    if (currentSlug && safeString(p.slug).toLowerCase() === currentSlug) return false;
    return true;
  });

  const score = (p: Product): number => {
    const pType = p.productType === 'part' || p.product_type === 'part' ? 'part' : 'kit';
    const pCat = safeString(p.categoryName).trim().toLowerCase();
    let s = 0;
    if (pType === currentType) s += 10;
    if (currentCategory && pCat && pCat === currentCategory) s += 6;
    if (safeNumber(p.stock, 0) > 0) s += 3;
    if (p.featured) s += 1;
    return s;
  };

  return [...candidates]
    .sort((a, b) => {
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return safeNumber(a.price, 0) - safeNumber(b.price, 0);
    })
    .slice(0, Math.max(0, limit));
}
