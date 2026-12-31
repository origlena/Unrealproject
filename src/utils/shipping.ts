export type ShippingScope = 'WB_ONLY' | 'PAN_INDIA';

export const FREE_SHIPPING_THRESHOLD = 999;
export const STANDARD_SHIPPING_FEE = 79;

export const STORE_SHIPPING_POLICY = {
  currency: 'INR',
  countryCode: 'IN',
  freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
  standardShippingFee: STANDARD_SHIPPING_FEE,
  handlingMinDays: 0,
  handlingMaxDays: 1,
  transitMinDays: 2,
  transitMaxDays: 5,
  policyUrl: 'https://www.craftolearn.in/shipping',
} as const;

export const STORE_RETURN_POLICY = {
  countryCode: 'IN',
  merchantReturnDays: 10,
  policyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  returnMethod: 'https://schema.org/ReturnByMail',
  returnFees: 'https://schema.org/FreeReturn',
  policyUrl: 'https://www.craftolearn.in/returns',
} as const;

export interface ShippingPolicyConfig {
  scope: ShippingScope;
  isPanIndia: boolean;
  serviceName: string;
  shortRegionLabel: string;
  summaryText: string;
  dispatchNote: string;
  areaServed: string | { '@type': 'AdministrativeArea'; name: string; containedInPlace: { '@type': 'Country'; name: string } };
  definedRegion: { '@type': 'DefinedRegion'; addressCountry: 'IN'; addressRegion?: string };
  merchantShippingRegion?: string;
}

export function resolveShippingScope(raw?: string | null): ShippingScope {
  const normalized = String(raw || '').trim().toUpperCase();
  if (normalized === 'PAN_INDIA' || normalized === 'IN' || normalized === 'INDIA' || normalized === 'ALL_INDIA') {
    return 'PAN_INDIA';
  }
  return 'WB_ONLY';
}

export function getServerShippingScope(override?: string | null): ShippingScope {
  if (override !== undefined && override !== null && String(override).trim() !== '') {
    return resolveShippingScope(override);
  }
  const envVal =
    typeof process !== 'undefined' && process?.env
      ? process.env.SHIPPING_SCOPE || process.env.VITE_SHIPPING_SCOPE
      : '';
  return resolveShippingScope(envVal);
}

export function getShippingPolicyConfig(rawScope?: string | null): ShippingPolicyConfig {
  const scope = resolveShippingScope(rawScope);
  if (scope === 'PAN_INDIA') {
    return {
      scope,
      isPanIndia: true,
      serviceName: 'Standard Pan-India Delivery',
      shortRegionLabel: 'Pan-India',
      summaryText: `Free Pan-India delivery on orders above ₹${FREE_SHIPPING_THRESHOLD} (₹${STANDARD_SHIPPING_FEE} flat shipping below ₹${FREE_SHIPPING_THRESHOLD}), dispatched across West Bengal and serviceable Indian PIN codes.`,
      dispatchNote: 'Dispatched across West Bengal (Kolkata, Siliguri, Balurghat, Durgapur, Howrah) and Pan-India',
      areaServed: 'IN',
      definedRegion: {
        '@type': 'DefinedRegion',
        addressCountry: 'IN',
      },
    };
  }
  return {
    scope,
    isPanIndia: false,
    serviceName: 'West Bengal Standard Delivery',
    shortRegionLabel: 'West Bengal, India',
    summaryText: `Free delivery within West Bengal on orders above ₹${FREE_SHIPPING_THRESHOLD} (₹${STANDARD_SHIPPING_FEE} flat shipping below ₹${FREE_SHIPPING_THRESHOLD}). Serviceable for West Bengal PIN codes (700001–743999, excluding Sikkim 737xxx).`,
    dispatchNote: 'Dispatched across West Bengal (Kolkata, Siliguri, Balurghat, Durgapur, Howrah)',
    areaServed: {
      '@type': 'AdministrativeArea',
      name: 'West Bengal',
      containedInPlace: {
        '@type': 'Country',
        name: 'India',
      },
    },
    definedRegion: {
      '@type': 'DefinedRegion',
      addressCountry: 'IN',
      addressRegion: 'WB',
    },
    merchantShippingRegion: 'WB',
  };
}

/**
 * Validates whether a 6-digit Indian PIN code is serviceable in West Bengal.
 * West Bengal PIN codes span 700xxx–736xxx and 738xxx–743xxx (737xxx is Sikkim).
 */
export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9]\d{5}$/.test(String(pincode || '').trim());
}

export function isWestBengalPincode(pincode: string): boolean {
  const clean = String(pincode || '').trim();
  if (!isValidIndianPincode(clean)) return false;
  const prefix = Number(clean.slice(0, 3));
  return prefix >= 700 && prefix <= 743 && prefix !== 737;
}

export function checkShippingServiceability(
  pincode: string,
  scope: 'WB_ONLY' | 'PAN_INDIA'
): { serviceable: boolean; reason?: string } {
  const clean = String(pincode || '').trim();
  if (!isValidIndianPincode(clean)) {
    return {
      serviceable: false,
      reason: 'Please enter a valid 6-digit Indian PIN code.',
    };
  }
  if (scope === 'WB_ONLY' && !isWestBengalPincode(clean)) {
    return {
      serviceable: false,
      reason:
        'Shipping is currently available only within West Bengal (PIN codes 700001–743999, excluding Sikkim 737xxx).',
    };
  }
  return { serviceable: true };
}

export function computeShippingFee(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
}
