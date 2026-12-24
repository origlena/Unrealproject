import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';

interface WishlistContextType {
  projectIds: string[];
  productIds: string[];
  totalCount: number;
  isInWishlist: (type: 'project' | 'product', id: string) => boolean;
  toggleWishlist: (type: 'project' | 'product', id: string) => Promise<boolean>;
  addToWishlist: (type: 'project' | 'product', id: string) => Promise<void>;
  removeFromWishlist: (type: 'project' | 'product', id: string) => Promise<void>;
  clearWishlist: () => Promise<void>;
  isSyncing: boolean;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

const WISHLIST_STORAGE_KEY = 'craftolearn_wishlist_v1';

interface StoredWishlist {
  projectIds: string[];
  productIds: string[];
}

export const WishlistProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser, userProfile } = useAuth();
  const [wishlist, setWishlist] = useState<StoredWishlist>(() => {
    try {
      const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          projectIds: Array.isArray(parsed.projectIds) ? parsed.projectIds : [],
          productIds: Array.isArray(parsed.productIds) ? parsed.productIds : [],
        };
      }
    } catch (e) {
      console.warn('Failed to parse wishlist from localStorage:', e);
    }
    return { projectIds: [], productIds: [] };
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const activeUserIdRef = useRef<string | null>(null);

  const saveToLocal = (data: StoredWishlist) => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save wishlist to localStorage:', e);
    }
  };

  // Sync with Firestore whenever user authentication state transitions
  useEffect(() => {
    const userId = currentUser?.uid || userProfile?.uid || null;

    if (userId && userId !== activeUserIdRef.current) {
      activeUserIdRef.current = userId;
      const syncOnLogin = async () => {
        try {
          setIsSyncing(true);
          const cloudWishlist = await userService.getUserWishlist(userId);

          // Get local guest items
          let currentLocal: StoredWishlist = { projectIds: [], productIds: [] };
          try {
            const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
            if (saved) {
              const parsed = JSON.parse(saved);
              currentLocal = {
                projectIds: Array.isArray(parsed.projectIds) ? parsed.projectIds : [],
                productIds: Array.isArray(parsed.productIds) ? parsed.productIds : [],
              };
            }
          } catch {
            currentLocal = wishlist;
          }

          // Merge unique IDs
          const merged: StoredWishlist = {
            projectIds: Array.from(
              new Set([...(cloudWishlist.projectIds || []), ...(currentLocal.projectIds || [])])
            ),
            productIds: Array.from(
              new Set([...(cloudWishlist.productIds || []), ...(currentLocal.productIds || [])])
            ),
          };

          setWishlist(merged);
          saveToLocal(merged);

          // Persist merged wishlist to Firestore
          await userService.saveUserWishlist(userId, merged);
        } catch (err) {
          console.warn('Error syncing wishlist with user account:', err);
        } finally {
          setIsSyncing(false);
        }
      };

      syncOnLogin();
    } else if (!userId && activeUserIdRef.current !== null) {
      // User logged out
      activeUserIdRef.current = null;
    }
  }, [currentUser?.uid, userProfile?.uid]);

  const persistWishlist = async (updated: StoredWishlist) => {
    setWishlist(updated);
    saveToLocal(updated);
    const userId = currentUser?.uid || userProfile?.uid;
    if (userId) {
      try {
        setIsSyncing(true);
        await userService.saveUserWishlist(userId, updated);
      } catch (err) {
        console.warn('Error updating account wishlist:', err);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const isInWishlist = (type: 'project' | 'product', id: string): boolean => {
    if (!id) return false;
    if (type === 'project') {
      return wishlist.projectIds.includes(id);
    }
    return wishlist.productIds.includes(id);
  };

  const addToWishlist = async (type: 'project' | 'product', id: string): Promise<void> => {
    if (!id) return;
    if (isInWishlist(type, id)) return;

    const updated: StoredWishlist =
      type === 'project'
        ? { ...wishlist, projectIds: [...wishlist.projectIds, id] }
        : { ...wishlist, productIds: [...wishlist.productIds, id] };

    await persistWishlist(updated);
  };

  const removeFromWishlist = async (type: 'project' | 'product', id: string): Promise<void> => {
    if (!id) return;

    const updated: StoredWishlist =
      type === 'project'
        ? { ...wishlist, projectIds: wishlist.projectIds.filter((item) => item !== id) }
        : { ...wishlist, productIds: wishlist.productIds.filter((item) => item !== id) };

    await persistWishlist(updated);
  };

  const toggleWishlist = async (type: 'project' | 'product', id: string): Promise<boolean> => {
    if (!id) return false;
    const currentlyIn = isInWishlist(type, id);
    if (currentlyIn) {
      await removeFromWishlist(type, id);
      return false;
    } else {
      await addToWishlist(type, id);
      return true;
    }
  };

  const clearWishlist = async (): Promise<void> => {
    const empty: StoredWishlist = { projectIds: [], productIds: [] };
    await persistWishlist(empty);
  };

  const totalCount = wishlist.projectIds.length + wishlist.productIds.length;

  return (
    <WishlistContext.Provider
      value={{
        projectIds: wishlist.projectIds,
        productIds: wishlist.productIds,
        totalCount,
        isInWishlist,
        toggleWishlist,
        addToWishlist,
        removeFromWishlist,
        clearWishlist,
        isSyncing,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = (): WishlistContextType => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
};
