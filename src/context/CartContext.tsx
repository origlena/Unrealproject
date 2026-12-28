import React, { createContext, useContext, useEffect, useState, useRef, useCallback, ReactNode } from 'react';
import { AppliedCoupon, CartItem, Product } from '../types';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';
import {
  loadSavedAppliedCoupon,
  saveAppliedCoupon,
  validateCouponRemote,
} from '../services/couponService';
import { clampCartQuantity } from '../utils/storefront';
import { trackAddToCart, trackRemoveFromCart } from '../utils/analytics';

export interface CartToast {
  id: number;
  message: string;
  tone?: 'success' | 'warning' | 'info';
  showCartAction?: boolean;
}

interface CartContextType {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addToCart: (product: Product, quantity?: number) => { success: boolean; message?: string };
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => { success: boolean; message?: string };
  clearCart: () => void;
  isSyncing: boolean;
  isAccountConnected: boolean;
  syncWithAccount: () => Promise<void>;
  lastAddedAt: number;
  cartToast: CartToast | null;
  dismissCartToast: () => void;
  showToast: (message: string, tone?: 'success' | 'warning' | 'info', showCartAction?: boolean) => void;
  appliedCoupon: AppliedCoupon | null;
  couponLoading: boolean;
  couponError: string | null;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => void;
  clearCouponError: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'craftolearn_cart_v1';

const sanitizeCartItems = (raw: unknown): CartItem[] => {
  if (!Array.isArray(raw)) return [];
  const dedup = new Map<string, CartItem>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as CartItem;
    if (!item.product || typeof item.product !== 'object' || !item.product.id) continue;
    const stock = typeof item.product.stock === 'number' ? item.product.stock : 0;
    const clampedQty = clampCartQuantity(item.quantity, stock);
    if (clampedQty <= 0) continue;
    const prev = dedup.get(item.product.id);
    if (prev) {
      dedup.set(item.product.id, {
        product: { ...prev.product, ...item.product },
        quantity: clampCartQuantity(Math.max(prev.quantity, clampedQty), stock),
      });
    } else {
      dedup.set(item.product.id, {
        product: item.product,
        quantity: clampedQty,
      });
    }
  }
  return Array.from(dedup.values()).filter((item) => item.quantity > 0);
};

export const CartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser, userProfile } = useAuth();
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? sanitizeCartItems(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCouponState] = useState<AppliedCoupon | null>(() => loadSavedAppliedCoupon());
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastAddedAt, setLastAddedAt] = useState(0);
  const [cartToast, setCartToast] = useState<CartToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isInitializedRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);
  const couponApplyLockRef = useRef(false);
  const lastValidatedKeyRef = useRef<string | null>(null);
  const revalidateAbortRef = useRef<AbortController | null>(null);

  const setAppliedCoupon = useCallback((next: AppliedCoupon | null) => {
    setAppliedCouponState(next);
    saveAppliedCoupon(next);
  }, []);

  const dismissCartToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setCartToast(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: 'success' | 'warning' | 'info' = 'success',
      showCartAction: boolean = false
    ) => {
      const now = Date.now();
      setCartToast({ id: now, message, tone, showCartAction });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setCartToast(null);
        toastTimerRef.current = null;
      }, 3400);
    },
    []
  );

  const triggerAddedFeedback = (productName: string) => {
    const now = Date.now();
    setLastAddedAt(now);
    showToast(`Added ${productName} to cart`, 'success', true);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (revalidateAbortRef.current) {
        revalidateAbortRef.current.abort();
      }
    };
  }, []);

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const itemsSignature = items.map((i) => `${i.product.id}:${i.quantity}`).join('|');

  // Helper to persist to localStorage
  const saveToLocal = (newItems: CartItem[]) => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(newItems));
    } catch (e) {
      console.warn('Failed to save cart to localStorage:', e);
    }
  };

  // Helper to merge local items with cloud items while enforcing stock limits
  const mergeCarts = (local: CartItem[], cloud: CartItem[]): CartItem[] => {
    const mergedMap = new Map<string, CartItem>();

    for (const cItem of sanitizeCartItems(cloud)) {
      mergedMap.set(cItem.product.id, { ...cItem });
    }

    for (const lItem of sanitizeCartItems(local)) {
      const existing = mergedMap.get(lItem.product.id);
      if (existing) {
        const mergedProduct = { ...existing.product, ...lItem.product };
        const maxStock = typeof mergedProduct.stock === 'number' ? mergedProduct.stock : 0;
        const higherQty = Math.max(existing.quantity, lItem.quantity);
        const clampedQty = clampCartQuantity(higherQty, maxStock);
        if (clampedQty > 0) {
          mergedMap.set(lItem.product.id, {
            product: mergedProduct,
            quantity: clampedQty,
          });
        } else {
          mergedMap.delete(lItem.product.id);
        }
      } else {
        mergedMap.set(lItem.product.id, { ...lItem });
      }
    }

    return Array.from(mergedMap.values()).filter((item) => item.quantity > 0);
  };

  // Sync with Supabase whenever user authentication state transitions
  useEffect(() => {
    const userId = currentUser?.uid || userProfile?.uid || null;

    // Case 1: User just signed in or switched account
    if (userId && userId !== activeUserIdRef.current) {
      activeUserIdRef.current = userId;
      const syncOnLogin = async () => {
        try {
          setIsSyncing(true);
          const cloudCart = await userService.getUserCart(userId);

          let currentLocal: CartItem[] = [];
          try {
            const saved = localStorage.getItem(CART_STORAGE_KEY);
            currentLocal = saved ? sanitizeCartItems(JSON.parse(saved)) : items;
          } catch {
            currentLocal = items;
          }

          const merged = mergeCarts(currentLocal, cloudCart);
          setItems(merged);
          saveToLocal(merged);

          await userService.saveUserCart(userId, merged);
        } catch (err) {
          console.warn('Error syncing cart with user account:', err);
        } finally {
          setIsSyncing(false);
          isInitializedRef.current = true;
        }
      };

      syncOnLogin();
    } else if (!userId && activeUserIdRef.current !== null) {
      activeUserIdRef.current = null;
      isInitializedRef.current = true;
    } else if (!isInitializedRef.current) {
      isInitializedRef.current = true;
    }
  }, [currentUser?.uid, userProfile?.uid]);

  // Silent auto-revalidation when cart items/subtotal change while a coupon is active (debounced 300ms).
  // Never clears the coupon on transient network errors, cart sync, or PIN lookups.
  useEffect(() => {
    if (!appliedCoupon || items.length === 0) return;

    const validationKey = `${appliedCoupon.code}:${subtotal}:${itemsSignature}`;
    if (lastValidatedKeyRef.current === validationKey) return;

    const timer = window.setTimeout(async () => {
      if (revalidateAbortRef.current) {
        revalidateAbortRef.current.abort();
      }
      const controller = new AbortController();
      revalidateAbortRef.current = controller;

      const result = await validateCouponRemote({
        code: appliedCoupon.code,
        subtotal,
        items: items.map((entry) => ({
          productId: entry.product.id,
          quantity: entry.quantity,
        })),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (result.ok === true) {
        lastValidatedKeyRef.current = validationKey;
        setCouponError(null);
        // Only write state if discount or metadata actually changed
        if (
          result.data.discountAmount !== appliedCoupon.discountAmount ||
          result.data.minOrderAmount !== appliedCoupon.minOrderAmount ||
          result.data.discountValue !== appliedCoupon.discountValue ||
          result.data.discountType !== appliedCoupon.discountType ||
          result.data.description !== appliedCoupon.description
        ) {
          setAppliedCoupon(result.data);
        }
      } else if (result.status >= 400 && result.status < 500) {
        // Explicit server rejection (e.g., dropped below minOrderAmount, expired, deactivated)
        const removedCode = appliedCoupon.code;
        lastValidatedKeyRef.current = null;
        setAppliedCoupon(null);
        setCouponError(null);
        showToast(
          result.error || `Coupon ${removedCode} was removed because your cart no longer qualifies.`,
          'warning',
          false
        );
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [appliedCoupon?.code, subtotal, itemsSignature, items.length]);

  // Sync mutations to Supabase in the background
  const persistToAccount = async (updatedItems: CartItem[]) => {
    saveToLocal(updatedItems);
    const userId = currentUser?.uid || userProfile?.uid;
    if (userId) {
      try {
        setIsSyncing(true);
        await userService.saveUserCart(userId, updatedItems);
      } catch (err) {
        console.warn('Error updating account cart:', err);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const applyCoupon = useCallback(
    async (rawCode: string): Promise<boolean> => {
      if (couponApplyLockRef.current) return false;
      const cleanCode = String(rawCode || '').trim().toUpperCase();
      if (!cleanCode) {
        setCouponError('Please enter a coupon code.');
        return false;
      }

      couponApplyLockRef.current = true;
      setCouponLoading(true);
      setCouponError(null);

      try {
        const result = await validateCouponRemote({
          code: cleanCode,
          subtotal,
          items: items.map((entry) => ({
            productId: entry.product.id,
            quantity: entry.quantity,
          })),
        });

        if (result.ok === true) {
          lastValidatedKeyRef.current = `${result.data.code}:${subtotal}:${itemsSignature}`;
          setAppliedCoupon(result.data);
          setCouponError(null);
          return true;
        }

        if (result.code !== 'ABORTED') {
          setCouponError(result.error || `Invalid coupon code: ${cleanCode}`);
        }
        return false;
      } finally {
        couponApplyLockRef.current = false;
        setCouponLoading(false);
      }
    },
    [subtotal, items, itemsSignature, setAppliedCoupon]
  );

  const removeCoupon = useCallback(() => {
    if (revalidateAbortRef.current) {
      revalidateAbortRef.current.abort();
      revalidateAbortRef.current = null;
    }
    lastValidatedKeyRef.current = null;
    setAppliedCoupon(null);
    setCouponError(null);
  }, [setAppliedCoupon]);

  const clearCouponError = useCallback(() => {
    setCouponError(null);
  }, []);

  const addToCart = (product: Product, quantity: number = 1): { success: boolean; message?: string } => {
    const maxStock = typeof product.stock === 'number' ? Math.max(0, Math.floor(product.stock)) : 0;
    if (maxStock <= 0) {
      return { success: false, message: 'Sorry, this kit is currently out of stock.' };
    }

    const safeAddQty = clampCartQuantity(quantity, maxStock);
    if (safeAddQty <= 0) {
      return { success: false, message: 'Please select a valid quantity.' };
    }

    const existingIndex = items.findIndex((item) => item.product.id === product.id);
    let updated: CartItem[];

    if (existingIndex > -1) {
      const currentQty = items[existingIndex].quantity;
      const requestedQty = currentQty + Math.floor(quantity);

      if (requestedQty > maxStock) {
        return {
          success: false,
          message: `Only ${maxStock} units available in stock.`,
        };
      }

      updated = [...items];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: clampCartQuantity(requestedQty, maxStock),
        product,
      };
    } else {
      if (Math.floor(quantity) > maxStock) {
        return {
          success: false,
          message: `Only ${maxStock} units available in stock.`,
        };
      }

      updated = [...items, { product, quantity: safeAddQty }];
    }

    setItems(updated);
    void persistToAccount(updated);
    trackAddToCart(product, safeAddQty);
    triggerAddedFeedback(product.name);
    return { success: true, message: 'Added to cart!' };
  };

  const removeFromCart = (productId: string) => {
    const removed = items.find((item) => item.product.id === productId);
    const updated = items.filter((item) => item.product.id !== productId);
    setItems(updated);
    void persistToAccount(updated);
    if (removed) {
      trackRemoveFromCart(removed.product, removed.quantity);
    }
    if (items.length > 0 && updated.length === 0) {
      removeCoupon();
    }
  };

  const updateQuantity = (productId: string, quantity: number): { success: boolean; message?: string } => {
    if (!Number.isFinite(quantity) || Math.floor(quantity) <= 0) {
      removeFromCart(productId);
      return { success: true };
    }

    const existing = items.find((item) => item.product.id === productId);
    if (!existing) return { success: false, message: 'Item not found in cart.' };

    const maxStock = typeof existing.product.stock === 'number' ? Math.max(0, Math.floor(existing.product.stock)) : 0;
    if (maxStock <= 0) {
      removeFromCart(productId);
      return { success: false, message: 'This item is currently out of stock and was removed.' };
    }

    const requested = Math.floor(quantity);
    if (requested > maxStock) {
      return {
        success: false,
        message: `Cannot add more than ${maxStock} available in stock.`,
      };
    }

    const clamped = clampCartQuantity(requested, maxStock);
    const delta = clamped - existing.quantity;
    const updated = items.map((item) =>
      item.product.id === productId ? { ...item, quantity: clamped } : item
    );
    setItems(updated);
    void persistToAccount(updated);
    if (delta > 0) {
      trackAddToCart(existing.product, delta);
    } else if (delta < 0) {
      trackRemoveFromCart(existing.product, Math.abs(delta));
    }
    return { success: true };
  };

  const clearCart = useCallback(() => {
    setItems([]);
    saveToLocal([]);
    removeCoupon();
    const userId = currentUser?.uid || userProfile?.uid;
    if (userId) {
      userService.clearUserCart(userId).catch(console.warn);
    }
  }, [currentUser?.uid, userProfile?.uid, removeCoupon]);

  const syncWithAccount = async () => {
    const userId = currentUser?.uid || userProfile?.uid;
    if (!userId) return;
    try {
      setIsSyncing(true);
      const cloudCart = await userService.getUserCart(userId);
      const merged = mergeCarts(items, cloudCart);
      setItems(merged);
      await persistToAccount(merged);
    } catch (err) {
      console.warn('Manual cart sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isSyncing,
        isAccountConnected: Boolean(currentUser || userProfile),
        syncWithAccount,
        lastAddedAt,
        cartToast,
        dismissCartToast,
        showToast,
        appliedCoupon,
        couponLoading,
        couponError,
        applyCoupon,
        removeCoupon,
        clearCouponError,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
