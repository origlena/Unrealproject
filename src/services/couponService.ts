import {
  storeDelete,
  storeList,
  storeSet,
  storeUpdate,
} from '../lib/supabaseStore';
import { Coupon } from '../types';

const COUPONS = 'coupons';
const LOCAL_STORAGE_KEY = 'craftolearn_coupons_cache';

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
