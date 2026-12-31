/**
 * CraftoLearn V2 — Single Source of Truth for Brand, Legal & Shipping Config.
 * Override values in production using VITE_* environment variables.
 */
export type ShippingScope = 'WB_ONLY' | 'PAN_INDIA';
export { STORE_SHIPPING_POLICY, STORE_RETURN_POLICY } from '../utils/shipping';

const rawShippingScope = (import.meta.env.VITE_SHIPPING_SCOPE || 'WB_ONLY').toUpperCase();
const shippingScope: ShippingScope = rawShippingScope === 'PAN_INDIA' ? 'PAN_INDIA' : 'WB_ONLY';

const gstRegistered = String(import.meta.env.VITE_GST_REGISTERED || 'false').toLowerCase() === 'true';
const rawGstin = (import.meta.env.VITE_GSTIN || '').trim();

export const CANONICAL_SITE_URL = 'https://www.craftolearn.in';

export function getCanonicalSiteUrl(): string {
  const raw = String(import.meta.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return CANONICAL_SITE_URL;

  let candidate = raw;
  if (/^http:\/\//i.test(candidate)) {
    candidate = `https://${candidate.slice('http://'.length)}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host.endsWith('.vercel.app') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return CANONICAL_SITE_URL;
    }
    if (host === 'craftolearn.in') {
      return CANONICAL_SITE_URL;
    }
    return `https://${host}${parsed.port ? `:${parsed.port}` : ''}`;
  } catch {
    return CANONICAL_SITE_URL;
  }
}

export const BRAND = {
  name: import.meta.env.VITE_BRAND_NAME || 'CraftoLearn',
  legalName: import.meta.env.VITE_LEGAL_BUSINESS_NAME || '[YOUR REGISTERED LEGAL NAME]',
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'craftolearn@gmail.com',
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
  siteUrl: getCanonicalSiteUrl(),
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
