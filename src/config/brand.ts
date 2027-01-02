/**
 * CraftoLearn V2 — Single Source of Truth for Brand, Legal & Shipping Config.
 * Override values in production using VITE_* environment variables.
 */
import {
  FREE_SHIPPING_THRESHOLD,
  getShippingPolicyConfig,
  resolveShippingScope,
  ShippingScope,
  STANDARD_SHIPPING_FEE,
  STORE_RETURN_POLICY,
  STORE_SHIPPING_POLICY,
} from '../utils/shipping';

export type { ShippingScope };
export {
  STORE_SHIPPING_POLICY,
  STORE_RETURN_POLICY,
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  getShippingPolicyConfig,
  resolveShippingScope,
};

const shippingScope: ShippingScope = resolveShippingScope(import.meta.env.VITE_SHIPPING_SCOPE || 'PAN_INDIA');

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
  brandName: import.meta.env.VITE_BRAND_NAME || 'CraftoLearn',
  legalName: import.meta.env.VITE_LEGAL_BUSINESS_NAME || 'Origlena', // TODO (DECISION BLOCK): confirm registered proprietor legal name
  founderName: 'Jarjish Alam',
  displayBrand: 'CraftoLearn by Origlena',
  canonicalUrl: CANONICAL_SITE_URL,
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'craftolearn@gmail.com',
  // Owner-confirmed public support phone. Override with VITE_SUPPORT_PHONE if changed.
  supportPhone: (import.meta.env.VITE_SUPPORT_PHONE || '+91 7679565807').trim(),
  whatsappNumber: (import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, ''),
  // TODO (DECISION BLOCK): set VITE_REGISTERED_ADDRESS when public business address is confirmed. UI falls back to dispatchRegion.
  address: (import.meta.env.VITE_REGISTERED_ADDRESS || '').trim(),
  city: import.meta.env.VITE_REGISTERED_CITY || 'West Bengal',
  state: import.meta.env.VITE_REGISTERED_STATE || 'West Bengal',
  dispatchRegion: 'West Bengal, India',
  country: 'India',
  gstRegistered,
  gstin: gstRegistered ? rawGstin : '',
  shippingScope,
  freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
  flatShippingFee: STANDARD_SHIPPING_FEE,
  returnWindowDays: STORE_RETURN_POLICY.merchantReturnDays,
  dispatchTimeLabel: (import.meta.env.VITE_DISPATCH_TIME || '1–2 business days').trim(),
  deliveryTimeLabel: (import.meta.env.VITE_DELIVERY_TIME || '3–7 business days').trim(),
  paymentMethodsLabel: 'Instant UPI only',
  codAvailable: false,
  refundTimelineLabel: '',
  // Owner-confirmed Instagram handle; other socials remain blank until confirmed via env vars
  socialLinks: {
    instagram: (import.meta.env.VITE_SOCIAL_INSTAGRAM || 'https://www.instagram.com/craftolearn').trim(),
    youtube: (import.meta.env.VITE_SOCIAL_YOUTUBE || '').trim(),
    github: (import.meta.env.VITE_SOCIAL_GITHUB || '').trim(),
    linkedin: (import.meta.env.VITE_SOCIAL_LINKEDIN || '').trim(),
  },
  siteUrl: getCanonicalSiteUrl(),
  isPlaceholderContact: (val: string) => !val || (val.includes('[') && val.includes(']')),
} as const;

export function hasPublicPhone(): boolean {
  return Boolean(
    BRAND.supportPhone &&
      !BRAND.isPlaceholderContact(BRAND.supportPhone) &&
      BRAND.supportPhone.replace(/\D/g, '').length >= 10
  );
}

export function getSupportPhoneHref(): string | null {
  if (!hasPublicPhone()) return null;
  const cleaned = BRAND.supportPhone.replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  return `tel:${cleaned}`;
}

export function hasPublicAddress(): boolean {
  return Boolean(BRAND.address && !BRAND.isPlaceholderContact(BRAND.address));
}

export function getPublicAddressLabel(): string {
  return hasPublicAddress() ? BRAND.address : BRAND.dispatchRegion;
}

export function getPublicSocialLinks(): Array<{ id: 'instagram' | 'youtube' | 'github' | 'linkedin'; label: string; url: string }> {
  const entries: Array<{ id: 'instagram' | 'youtube' | 'github' | 'linkedin'; label: string; url: string }> = [
    { id: 'instagram', label: 'Instagram', url: BRAND.socialLinks.instagram },
    { id: 'youtube', label: 'YouTube', url: BRAND.socialLinks.youtube },
    { id: 'github', label: 'GitHub', url: BRAND.socialLinks.github },
    { id: 'linkedin', label: 'LinkedIn', url: BRAND.socialLinks.linkedin },
  ];
  return entries.filter((item) => /^https:\/\//i.test(item.url));
}

/**
 * Assumed price (in INR) for a printed physical certificate, including delivery.
 * Pending CEO confirmation — this is the single place to change it.
 * All UI copy, order forms, and WhatsApp order messages read from this constant.
 */
export const PRINTED_CERTIFICATE_PRICE_INR = 149;
export const PRINTED_CERTIFICATE_PRICE_LABEL = `₹${PRINTED_CERTIFICATE_PRICE_INR} including delivery`;

function formatWhatsAppUrl(rawNumber: string, message?: string): string | null {
  const digits = String(rawNumber || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${full}${query}`;
}

export function getWhatsAppHref(message?: string): string | null {
  return formatWhatsAppUrl(BRAND.whatsappNumber, message);
}

export function getSupportWhatsAppHref(message?: string): string | null {
  return formatWhatsAppUrl(BRAND.whatsappNumber || BRAND.supportPhone, message);
}

export function getSupportEmailHref(subject?: string): string | null {
  if (!BRAND.supportEmail || BRAND.isPlaceholderContact(BRAND.supportEmail)) return null;
  return `mailto:${BRAND.supportEmail}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}

export function hasActiveGstInvoice(): boolean {
  return Boolean(BRAND.gstRegistered && BRAND.gstin && !BRAND.isPlaceholderContact(BRAND.gstin));
}
