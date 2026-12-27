import { CouponRule, evaluateCouponDiscount } from './pricing.js';

export interface PublicCouponData {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountAmount: number;
  minOrderAmount: number;
  description: string | null;
}

export type CouponLookupFn = (code: string) => Promise<CouponRule | null>;

export type CouponValidationResult =
  | {
      ok: true;
      data: PublicCouponData;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code?: 'INVALID_INPUT' | 'NOT_FOUND' | 'INACTIVE' | 'EXPIRED' | 'USAGE_LIMIT' | 'MIN_ORDER';
      minOrderAmount?: number;
    };

export function normalizeCouponCode(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase();
}

export function isValidCouponCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{1,64}$/.test(code);
}

export function rowToCouponRule(row: any, fallbackCode?: string): CouponRule {
  const cData = row?.data && typeof row.data === 'object' ? row.data : {};
  const rawMin = cData.minOrderAmount ?? cData.minOrderValue ?? cData.minSpend;
  const minOrderAmount = rawMin !== undefined && rawMin !== null && rawMin !== '' ? Math.max(0, Number(rawMin) || 0) : 0;
  const rawMax = cData.maxDiscount;
  const maxDiscount =
    rawMax !== undefined && rawMax !== null && rawMax !== '' && Number.isFinite(Number(rawMax))
      ? Math.max(0, Number(rawMax))
      : undefined;

  const rawLimit = cData.usageLimit;
  const usageLimit =
    rawLimit !== undefined && rawLimit !== null && rawLimit !== '' && Number.isFinite(Number(rawLimit))
      ? Math.max(0, Math.floor(Number(rawLimit)))
      : undefined;

  return {
    code: normalizeCouponCode(row?.code || cData.code || fallbackCode || ''),
    discountType: cData.discountType === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Math.max(0, Number(cData.discountValue ?? cData.discount ?? 0) || 0),
    minOrderAmount,
    maxDiscount,
    isActive: row?.is_active !== false && cData.isActive !== false && cData.active !== false,
    expiryDate: typeof cData.expiryDate === 'string' && cData.expiryDate.trim() ? cData.expiryDate.trim() : undefined,
    usageLimit,
    usedCount: Math.max(0, Math.floor(Number(row?.used_count ?? cData.usedCount ?? 0) || 0)),
    description: typeof cData.description === 'string' && cData.description.trim() ? cData.description.trim() : undefined,
  };
}

/**
 * Fetches a coupon rule strictly via server-side supabaseAdmin.
 * Never exposes the raw `coupons` table to the browser.
 */
export async function lookupCouponRuleByCode(
  supabase: any,
  rawCode: unknown
): Promise<CouponRule | null> {
  const cleanCode = normalizeCouponCode(rawCode);
  if (!cleanCode || !isValidCouponCodeFormat(cleanCode)) {
    return null;
  }

  const { data: couponRow, error } = await supabase
    .from('coupons')
    .select('id, code, is_active, used_count, data')
    .eq('code', cleanCode)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!couponRow) {
    return null;
  }

  return rowToCouponRule(couponRow, cleanCode);
}

/**
 * Single shared coupon validation + discount calculation logic used by BOTH:
 * - POST /api/coupons/validate (public guest + logged-in preview)
 * - POST /api/orders/create (server-authoritative final pricing)
 */
export async function validateCouponForSubtotal(params: {
  code: unknown;
  subtotal: unknown;
  lookupCoupon: CouponLookupFn;
  nowMs?: number;
}): Promise<CouponValidationResult> {
  const cleanCode = normalizeCouponCode(params.code);
  if (!cleanCode) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'Please enter a coupon code.',
    };
  }
  if (!isValidCouponCodeFormat(cleanCode)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'Coupon code contains invalid characters.',
    };
  }

  const numericSubtotal = Number(params.subtotal);
  if (!Number.isFinite(numericSubtotal) || numericSubtotal < 0 || numericSubtotal > 10_000_000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'A valid cart subtotal is required to apply a coupon.',
    };
  }
  const safeSubtotal = Math.round(numericSubtotal);

  const rule = await params.lookupCoupon(cleanCode);
  if (!rule) {
    return {
      ok: false,
      status: 400,
      code: 'NOT_FOUND',
      error: `Invalid coupon code: ${cleanCode}`,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const minOrderAmount = typeof rule.minOrderAmount === 'number' && rule.minOrderAmount > 0 ? rule.minOrderAmount : 0;

  if (rule.isActive === false) {
    return {
      ok: false,
      status: 400,
      code: 'INACTIVE',
      error: `Coupon ${rule.code} is no longer active.`,
    };
  }
  if (rule.expiryDate) {
    const expiry = new Date(rule.expiryDate).getTime();
    if (Number.isFinite(expiry) && expiry < nowMs) {
      return {
        ok: false,
        status: 400,
        code: 'EXPIRED',
        error: `Coupon ${rule.code} has expired.`,
      };
    }
  }
  if (
    typeof rule.usageLimit === 'number' &&
    rule.usageLimit > 0 &&
    typeof rule.usedCount === 'number' &&
    rule.usedCount >= rule.usageLimit
  ) {
    return {
      ok: false,
      status: 400,
      code: 'USAGE_LIMIT',
      error: `Coupon ${rule.code} has reached its usage limit.`,
    };
  }
  if (minOrderAmount > 0 && safeSubtotal < minOrderAmount) {
    return {
      ok: false,
      status: 400,
      code: 'MIN_ORDER',
      minOrderAmount,
      error: `Minimum order value of ₹${minOrderAmount} is required for coupon ${rule.code}.`,
    };
  }

  const evalResult = evaluateCouponDiscount(rule, safeSubtotal, nowMs);
  if (evalResult.error || !evalResult.appliedCode) {
    return {
      ok: false,
      status: 400,
      error: evalResult.error || `Coupon ${cleanCode} cannot be applied.`,
    };
  }

  return {
    ok: true,
    data: {
      code: evalResult.appliedCode,
      discountType: rule.discountType,
      discountValue: rule.discountValue,
      discountAmount: evalResult.discountAmount,
      minOrderAmount,
      description: rule.description ?? null,
    },
  };
}

export { evaluateCouponDiscount };
export type { CouponRule };
