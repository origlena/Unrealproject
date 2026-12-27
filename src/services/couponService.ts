import {
  storeDelete,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import { AppliedCoupon, Coupon } from '../types';

const COUPONS = 'coupons';
const LOCAL_STORAGE_KEY = 'craftolearn_coupons_cache';
export const APPLIED_COUPON_STORAGE_KEY = 'craftolearn_applied_coupon';

export interface ValidateCouponRemoteItem {
  productId?: string;
  projectSlug?: string;
  quantity: number;
}

export type ValidateCouponRemoteResult =
  | {
      ok: true;
      data: AppliedCoupon;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code?: string;
      minOrderAmount?: number;
    };

export function loadSavedAppliedCoupon(): AppliedCoupon | null {
  try {
    const raw = localStorage.getItem(APPLIED_COUPON_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.code !== 'string' || !parsed.code.trim()) {
      return null;
    }
    const discountAmount = Number(parsed.discountAmount);
    const discountValue = Number(parsed.discountValue);
    const minOrderAmount = Number(parsed.minOrderAmount || 0);
    return {
      code: parsed.code.trim().toUpperCase(),
      discountType: parsed.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number.isFinite(discountValue) ? Math.max(0, discountValue) : 0,
      discountAmount: Number.isFinite(discountAmount) ? Math.max(0, discountAmount) : 0,
      minOrderAmount: Number.isFinite(minOrderAmount) ? Math.max(0, minOrderAmount) : 0,
      description: typeof parsed.description === 'string' ? parsed.description : null,
    };
  } catch {
    return null;
  }
}

export function saveAppliedCoupon(coupon: AppliedCoupon | null): void {
  try {
    if (!coupon) {
      localStorage.removeItem(APPLIED_COUPON_STORAGE_KEY);
    } else {
      localStorage.setItem(APPLIED_COUPON_STORAGE_KEY, JSON.stringify(coupon));
    }
  } catch {
    // ignore storage errors
  }
}

export async function validateCouponRemote(params: {
  code: string;
  subtotal: number;
  items?: ValidateCouponRemoteItem[];
  signal?: AbortSignal;
}): Promise<ValidateCouponRemoteResult> {
  const cleanCode = String(params.code || '').trim().toUpperCase();
  if (!cleanCode) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'Please enter a coupon code.',
    };
  }

  try {
    const response = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: cleanCode,
        subtotal: Math.max(0, Math.round(Number(params.subtotal) || 0)),
        ...(params.items && params.items.length > 0 ? { items: params.items } : {}),
      }),
      signal: params.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload || payload.ok !== true || !payload.data) {
      return {
        ok: false,
        status: response.status,
        error:
          (payload && (payload.error || payload.message)) ||
          `Unable to apply coupon ${cleanCode}.`,
        code: payload?.code,
        minOrderAmount: typeof payload?.minOrderAmount === 'number' ? payload.minOrderAmount : undefined,
      };
    }

    const d = payload.data;
    return {
      ok: true,
      data: {
        code: String(d.code || cleanCode).trim().toUpperCase(),
        discountType: d.discountType === 'fixed' ? 'fixed' : 'percentage',
        discountValue: Number(d.discountValue) || 0,
        discountAmount: Math.max(0, Math.round(Number(d.discountAmount) || 0)),
        minOrderAmount: Math.max(0, Number(d.minOrderAmount) || 0),
        description: typeof d.description === 'string' ? d.description : null,
      },
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        code: 'ABORTED',
        error: '',
      };
    }
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Network error while verifying coupon. Please try again.',
    };
  }
}

const normalizeCoupon = (c: any): Coupon => {
  const minSpendVal = c.minSpend !== undefined ? Number(c.minSpend) : Number(c.minOrderAmount || 0);
  const activeStatus =
    c.isActive !== undefined ? Boolean(c.isActive) : Boolean(c.active !== undefined ? c.active : true);
  const cleanCode = String(c.code || '').trim().toUpperCase();
  return {
    ...c,
    id: c.id || cleanCode || `coupon-${Date.now()}`,
    code: cleanCode,
    discountType: c.discountType || 'percentage',
    discountValue: Number(c.discountValue) || 0,
    minSpend: minSpendVal,
    minOrderAmount: minSpendVal,
    isActive: activeStatus,
    active: activeStatus,
    usageLimit: c.usageLimit !== undefined ? Number(c.usageLimit) : 100,
    usedCount: c.usedCount !== undefined ? Number(c.usedCount) : 0,
    expiryDate: c.expiryDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: c.createdAt || new Date().toISOString(),
  };
};

const getLocalCoupons = (): Coupon[] => {
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed.map(normalizeCoupon);
    }
  } catch {
    // ignore
  }
  return [];
};

const saveLocalCoupons = (coupons: Coupon[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(coupons));
  } catch {
    // ignore
  }
};

export const couponService = {
  getCoupons(): Coupon[] {
    return getLocalCoupons();
  },

  async getCouponsAsync(): Promise<Coupon[]> {
    try {
      const list = (await storeList(COUPONS, { authRequired: true })).map(normalizeCoupon);
      saveLocalCoupons(list);
      return list;
    } catch (err) {
      console.warn('Coupons fetch skipped (admin-only):', err);
      return [];
    }
  },

  getCouponByCode(code: string): Coupon | undefined {
    const cleanCode = code.trim().toUpperCase();
    return getLocalCoupons().find((c) => c.code === cleanCode && (c.isActive || c.active));
  },

  validateCoupon(
    code: string,
    cartSubtotal: number
  ): { isValid: boolean; valid: boolean; coupon?: Coupon; discountAmount: number; message: string } {
    if (!code || !code.trim()) {
      return { isValid: false, valid: false, discountAmount: 0, message: 'Please enter a coupon code.' };
    }
    const coupon = this.getCouponByCode(code);
    if (!coupon) {
      return { isValid: false, valid: false, discountAmount: 0, message: 'Coupon will be verified at checkout.' };
    }
    const minSpendRequired = coupon.minSpend ?? coupon.minOrderAmount ?? 0;
    if (cartSubtotal < minSpendRequired) {
      return {
        isValid: false,
        valid: false,
        coupon,
        discountAmount: 0,
        message: `Coupon ${coupon.code} requires a minimum order spend of ₹${minSpendRequired}.`,
      };
    }
    if (coupon.expiryDate && new Date(coupon.expiryDate).getTime() < Date.now()) {
      return {
        isValid: false,
        valid: false,
        coupon,
        discountAmount: 0,
        message: `Coupon ${coupon.code} has expired.`,
      };
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return {
        isValid: false,
        valid: false,
        coupon,
        discountAmount: 0,
        message: `Coupon ${coupon.code} has reached its maximum usage limit.`,
      };
    }
    const discountAmount =
      coupon.discountType === 'percentage'
        ? Math.round((cartSubtotal * coupon.discountValue) / 100)
        : Math.min(coupon.discountValue, cartSubtotal);

    return {
      isValid: true,
      valid: true,
      coupon,
      discountAmount,
      message: `Coupon ${coupon.code} applied! Estimated savings: ₹${discountAmount}.`,
    };
  },

  async saveCoupon(couponData: Partial<Coupon> & { code: string }): Promise<Coupon> {
    const cleanCode = couponData.code.trim().toUpperCase();
    const coupon = normalizeCoupon({ ...couponData, id: couponData.id || cleanCode, code: cleanCode });
    await storeSet(COUPONS, coupon.id, coupon, true);
    const list = getLocalCoupons();
    const idx = list.findIndex((c) => c.id === coupon.id);
    if (idx !== -1) list[idx] = coupon;
    else list.unshift(coupon);
    saveLocalCoupons(list);
    return coupon;
  },

  async addCoupon(couponData: Omit<Coupon, 'id' | 'createdAt'>): Promise<Coupon> {
    return this.saveCoupon(couponData);
  },

  async toggleCouponStatus(id: string, active: boolean): Promise<Coupon | null> {
    const updated = await storeUpdate(COUPONS, id, { isActive: active, active });
    const normalized = normalizeCoupon(updated);
    const list = getLocalCoupons().map((c) => (c.id === id ? normalized : c));
    saveLocalCoupons(list);
    return normalized;
  },

  async updateCoupon(id: string, updates: Partial<Coupon>): Promise<Coupon | null> {
    const updated = await storeUpdate(COUPONS, id, updates);
    const normalized = normalizeCoupon(updated);
    const list = getLocalCoupons().map((c) => (c.id === id ? normalized : c));
    saveLocalCoupons(list);
    return normalized;
  },

  async deleteCoupon(id: string): Promise<boolean> {
    await storeDelete(COUPONS, id);
    saveLocalCoupons(getLocalCoupons().filter((c) => c.id !== id));
    return true;
  },
};
