/**
 * CraftoLearn V2 — Single Source of Truth for Brand, Legal & Shipping Config.
 * Override values in production using VITE_* environment variables.
 */
export type ShippingScope = 'WB_ONLY' | 'PAN_INDIA';

const rawShippingScope = (import.meta.env.VITE_SHIPPING_SCOPE || 'WB_ONLY').toUpperCase();
const shippingScope: ShippingScope = rawShippingScope === 'PAN_INDIA' ? 'PAN_INDIA' : 'WB_ONLY';

const gstRegistered = String(import.meta.env.VITE_GST_REGISTERED || 'false').toLowerCase() === 'true';
const rawGstin = (import.meta.env.VITE_GSTIN || '').trim();

export const BRAND = {
  name: import.meta.env.VITE_BRAND_NAME || 'CraftoLearn',
  legalName: import.meta.env.VITE_LEGAL_BUSINESS_NAME || '[YOUR REGISTERED LEGAL NAME]',
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || '[support@yourdomain.com]',
  supportPhone: import.meta.env.VITE_SUPPORT_PHONE || '[+91 XXXXX XXXXX]',
  whatsappNumber: (import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, ''),
  address:
    import.meta.env.VITE_REGISTERED_ADDRESS ||
    '[YOUR ACTUAL STREET, CITY, WEST BENGAL, PIN, INDIA]',
  city: import.meta.env.VITE_REGISTERED_CITY || 'West Bengal',
  state: import.meta.env.VITE_REGISTERED_STATE || 'West Bengal',
  country: 'India',
  gstRegistered,
  gstin: gstRegistered ? rawGstin : '',
  shippingScope,
  siteUrl: (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(
    /\/+$/,
    ''
  ),
  isPlaceholderContact: (val: string) => val.includes('[') && val.includes(']'),
} as const;

export function getWhatsAppHref(message?: string): string | null {
  const digits = BRAND.whatsappNumber || BRAND.supportPhone.replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${full}${query}`;
}

export function getSupportEmailHref(subject?: string): string | null {
  if (!BRAND.supportEmail || BRAND.isPlaceholderContact(BRAND.supportEmail)) return null;
  return `mailto:${BRAND.supportEmail}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}

export function hasActiveGstInvoice(): boolean {
  return Boolean(BRAND.gstRegistered && BRAND.gstin && !BRAND.isPlaceholderContact(BRAND.gstin));
}
