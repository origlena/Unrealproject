import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  checkShippingServiceability,
  computeShippingFee,
} from '../../src/utils/shipping.js';

export type ServerShippingScope = 'WB_ONLY' | 'PAN_INDIA';

export interface PricedLineItem {
  itemId: string;
  itemType: 'product' | 'project';
  productType?: 'kit' | 'part';
  title: string;
  slug?: string;
  thumbnail?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  projectId?: string;
  linkedProjectSlug?: string;
  syncedProductId?: string;
}

export interface CouponRule {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscount?: number;
  isActive?: boolean;
  expiryDate?: string;
  usageLimit?: number;
  usedCount?: number;
  description?: string;
}

export interface OrderPricingResult {
  items: PricedLineItem[];
  subtotal: number;
  discountAmount: number;
  appliedCouponCode: string | null;
  shippingFee: number;
  totalAmount: number;
  amountInPaise: number;
}

export function getServerShippingScope(): ServerShippingScope {
  const raw = (process.env.SHIPPING_SCOPE || process.env.VITE_SHIPPING_SCOPE || 'PAN_INDIA').trim().toUpperCase();
  return raw === 'WB_ONLY' || raw === 'WB' || raw === 'WEST_BENGAL' ? 'WB_ONLY' : 'PAN_INDIA';
}

export function validateShippingAddress(
  address: {
    fullName?: string;
    phone?: string;
    email?: string;
    addressLine1?: string;
    city?: string;
    state?: string;
    pincode?: string;
  },
  scope: ServerShippingScope = getServerShippingScope()
): { valid: boolean; error?: string } {
  if (!address || typeof address !== 'object') {
    return { valid: false, error: 'Shipping address is required.' };
  }
  const fullName = String(address.fullName || '').trim();
  const phone = String(address.phone || '').replace(/\D/g, '');
  const addressLine1 = String(address.addressLine1 || '').trim();
  const city = String(address.city || '').trim();
  const pincode = String(address.pincode || '').trim();

  if (fullName.length < 2) return { valid: false, error: 'Full name is required.' };
  if (phone.length < 10) return { valid: false, error: 'Valid 10-digit phone number is required.' };
  if (addressLine1.length < 5) return { valid: false, error: 'Complete street address is required.' };
  if (city.length < 2) return { valid: false, error: 'City is required.' };

  const pinCheck = checkShippingServiceability(pincode, scope);
  if (!pinCheck.serviceable) {
    return { valid: false, error: pinCheck.reason };
  }

  return { valid: true };
}

export function evaluateCouponDiscount(
  coupon: CouponRule | null | undefined,
  subtotal: number,
  nowMs: number = Date.now()
): { discountAmount: number; appliedCode: string | null; error?: string } {
  if (!coupon) {
    return { discountAmount: 0, appliedCode: null, error: 'Coupon code is invalid.' };
  }
  if (coupon.isActive === false) {
    return { discountAmount: 0, appliedCode: null, error: 'This coupon is no longer active.' };
  }
  if (coupon.expiryDate) {
    const expiry = new Date(coupon.expiryDate).getTime();
    if (Number.isFinite(expiry) && expiry < nowMs) {
      return { discountAmount: 0, appliedCode: null, error: 'This coupon has expired.' };
    }
  }
  if (
    typeof coupon.usageLimit === 'number' &&
    coupon.usageLimit > 0 &&
    typeof coupon.usedCount === 'number' &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return { discountAmount: 0, appliedCode: null, error: 'This coupon usage limit has been reached.' };
  }
  if (typeof coupon.minOrderAmount === 'number' && subtotal < coupon.minOrderAmount) {
    return {
      discountAmount: 0,
      appliedCode: null,
      error: `Minimum order value of ₹${coupon.minOrderAmount} is required for coupon ${coupon.code}.`,
    };
  }

  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = Math.round((subtotal * Math.max(0, Number(coupon.discountValue) || 0)) / 100);
    if (typeof coupon.maxDiscount === 'number' && coupon.maxDiscount > 0) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  } else {
    discount = Math.round(Math.max(0, Number(coupon.discountValue) || 0));
  }

  discount = Math.min(discount, subtotal);
  return {
    discountAmount: Math.max(0, discount),
    appliedCode: coupon.code.toUpperCase(),
  };
}

/**
 * Computes authoritative order pricing strictly from trusted catalog line items.
 * Never reads or trusts any client-submitted price, subtotal, discount, shipping, or total.
 */
export function calculateOrderPricing(
  trustedItems: Array<{
    itemId: string;
    itemType: 'product' | 'project';
    productType?: 'kit' | 'part';
    title: string;
    slug?: string;
    thumbnail?: string;
    unitPrice: number;
    quantity: number;
    projectId?: string;
    linkedProjectSlug?: string;
    syncedProductId?: string;
  }>,
  coupon?: CouponRule | null,
  nowMs: number = Date.now()
): OrderPricingResult {
  if (!Array.isArray(trustedItems) || trustedItems.length === 0) {
    throw new Error('Order must contain at least one valid item.');
  }

  const items: PricedLineItem[] = trustedItems.map((raw) => {
    const qty = Math.floor(Number(raw.quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100) {
      throw new Error(`Invalid quantity for ${raw.title || raw.itemId}.`);
    }
    const unitPrice = Math.round(Number(raw.unitPrice));
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid catalog price for ${raw.title || raw.itemId}.`);
    }
    return {
      itemId: raw.itemId,
      itemType: raw.itemType,
      ...(raw.productType ? { productType: raw.productType } : {}),
      title: raw.title,
      slug: raw.slug,
      thumbnail: raw.thumbnail,
      unitPrice,
      quantity: qty,
      lineTotal: unitPrice * qty,
      projectId: raw.projectId,
      linkedProjectSlug: raw.linkedProjectSlug,
      ...(raw.syncedProductId ? { syncedProductId: raw.syncedProductId } : {}),
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  let discountAmount = 0;
  let appliedCouponCode: string | null = null;

  if (coupon) {
    const evalResult = evaluateCouponDiscount(coupon, subtotal, nowMs);
    if (evalResult.error) {
      throw new Error(evalResult.error);
    }
    discountAmount = evalResult.discountAmount;
    appliedCouponCode = evalResult.appliedCode;
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  // Shipping is based on subtotal before coupon? Keep consistent with prompt:
  // "Free at ₹999+, else ₹49" on subtotal.
  const shippingFee = computeShippingFee(subtotal);
  const totalAmount = Math.max(0, discountedSubtotal + shippingFee);

  return {
    items,
    subtotal,
    discountAmount,
    appliedCouponCode,
    shippingFee,
    totalAmount,
    amountInPaise: Math.round(totalAmount * 100),
  };
}

export { FREE_SHIPPING_THRESHOLD, STANDARD_SHIPPING_FEE };
