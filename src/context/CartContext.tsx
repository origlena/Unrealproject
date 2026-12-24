import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { CartItem, Product } from '../types';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';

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
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'craftolearn_cart_v1';

export const CartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser, userProfile } = useAuth();
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const isInitializedRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);

  // Helper to persist to localStorage
  const saveToLocal = (newItems: CartItem[]) => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(newItems));
    } catch (e) {
      console.warn('Failed to save cart to localStorage:', e);
    }
  };

  // Helper to merge local items with cloud items
  const mergeCarts = (local: CartItem[], cloud: CartItem[]): CartItem[] => {
    const mergedMap = new Map<string, CartItem>();

    // 1. Add all cloud items
    for (const cItem of cloud) {
      if (cItem && cItem.product && cItem.product.id) {
        mergedMap.set(cItem.product.id, { ...cItem });
      }
    }

    // 2. Merge local items
    for (const lItem of local) {
      if (!lItem || !lItem.product || !lItem.product.id) continue;
      const existing = mergedMap.get(lItem.product.id);
      if (existing) {
        // Take the highest quantity, capped at stock (treating 0 as out of stock, not 999)
        const maxStock = typeof existing.product.stock === 'number' ? existing.product.stock : 999;
        const higherQty = Math.max(existing.quantity, lItem.quantity);
        existing.quantity = Math.min(maxStock, higherQty);
        // Refresh product info with local if fresher
        existing.product = { ...existing.product, ...lItem.product };
      } else {
        mergedMap.set(lItem.product.id, { ...lItem });
      }
    }

    return Array.from(mergedMap.values()).filter((item) => item.quantity > 0);
  };

  // Sync with Firestore whenever user authentication state transitions
  useEffect(() => {
    const userId = currentUser?.uid || userProfile?.uid || null;

    // Case 1: User just signed in or switched account
    if (userId && userId !== activeUserIdRef.current) {
      activeUserIdRef.current = userId;
      const syncOnLogin = async () => {
        try {
          setIsSyncing(true);
          const cloudCart = await userService.getUserCart(userId);
          
          // Get current local items
          let currentLocal: CartItem[] = [];
          try {
            const saved = localStorage.getItem(CART_STORAGE_KEY);
            currentLocal = saved ? JSON.parse(saved) : items;
          } catch {
            currentLocal = items;
          }

          const merged = mergeCarts(currentLocal, cloudCart);
          setItems(merged);
          saveToLocal(merged);

          // Save merged back to Firestore for account persistence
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
      // Case 2: User logged out
      activeUserIdRef.current = null;
      isInitializedRef.current = true;
    } else if (!isInitializedRef.current) {
      isInitializedRef.current = true;
    }
  }, [currentUser?.uid, userProfile?.uid]);

  // Sync mutations to Firestore in the background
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

  const addToCart = (product: Product, quantity: number = 1): { success: boolean; message?: string } => {
    if (product.stock <= 0) {
      return { success: false, message: 'Sorry, this kit is currently out of stock.' };
    }

    const existingIndex = items.findIndex((item) => item.product.id === product.id);
    let updated: CartItem[];

    if (existingIndex > -1) {
      const currentQty = items[existingIndex].quantity;
      const requestedQty = currentQty + quantity;

      if (requestedQty > product.stock) {
        return {
          success: false,
          message: `Only ${product.stock} units available in stock.`,
        };
      }

      updated = [...items];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: requestedQty,
        product, // refresh product data
      };
    } else {
      if (quantity > product.stock) {
        return {
          success: false,
          message: `Only ${product.stock} units available in stock.`,
        };
      }

      updated = [...items, { product, quantity }];
    }

    setItems(updated);
    void persistToAccount(updated);
    return { success: true, message: 'Added to cart!' };
  };

  const removeFromCart = (productId: string) => {
    const updated = items.filter((item) => item.product.id !== productId);
    setItems(updated);
    void persistToAccount(updated);
  };

  const updateQuantity = (productId: string, quantity: number): { success: boolean; message?: string } => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return { success: true };
    }

    const existing = items.find((item) => item.product.id === productId);
    if (!existing) return { success: false, message: 'Item not found in cart.' };

    if (quantity > existing.product.stock) {
      return {
        success: false,
        message: `Cannot add more than ${existing.product.stock} available in stock.`,
      };
    }

    const updated = items.map((item) =>
      item.product.id === productId ? { ...item, quantity } : item
    );
    setItems(updated);
    void persistToAccount(updated);
    return { success: true };
  };

  const clearCart = () => {
    setItems([]);
    saveToLocal([]);
    const userId = currentUser?.uid || userProfile?.uid;
    if (userId) {
      userService.clearUserCart(userId).catch(console.warn);
    }
  };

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

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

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
