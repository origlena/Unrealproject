import { storeGet, storeList, storeSet, storeUpdate } from '../lib/supabaseStore';
import { UserProfile, UserRole, CartItem } from '../types';
import { normalizeDisplayCurrency } from '../utils/catalog';

const USERS = 'users';

const mapUser = (data: Record<string, any>): UserProfile => ({
  uid: data.uid || data.id || '',
  name: data.name || 'User',
  email: data.email || '',
  photoURL: data.photoURL || '',
  role: (data.role as UserRole) || 'customer',
  phone: data.phone || '',
  phoneVerified: data.phoneVerified === true || data.phone_verified === true,
  bio: data.bio || '',
  specialization: data.specialization || '',
  gradeLevel: data.gradeLevel || '',
  avatarColor: data.avatarColor || '',
  shippingAddress: data.shippingAddress || undefined,
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt,
});

export const userService = {
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    try {
      const doc = await storeGet(USERS, uid, { authRequired: true });
      return doc ? mapUser(doc) : null;
    } catch (error) {
      console.error('Error fetching user profile:', error);
      return null;
    }
  },

  async createUserProfile(profile: {
    uid: string;
    name: string;
    email: string;
    photoURL?: string;
  }): Promise<UserProfile> {
    const existing = await this.getUserProfile(profile.uid);
    if (existing) return existing;

    const now = new Date().toISOString();
    const created = await storeSet(USERS, profile.uid, {
      uid: profile.uid,
      name: profile.name || 'Maker',
      email: profile.email,
      photoURL: profile.photoURL || '',
      role: 'customer',
      createdAt: now,
      updatedAt: now,
    });
    return mapUser(created);
  },

  async updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
    const safeData: Record<string, any> = { ...data };
    delete safeData.role;
    delete safeData.isAdmin;
    delete safeData.uid;
    delete safeData.createdAt;
    delete safeData.phoneVerified;
    delete safeData.phone_verified;
    delete safeData.authProvider;
    delete safeData.auth_provider;
    delete safeData.isBlocked;
    delete safeData.is_blocked;
    await storeSet(USERS, uid, safeData, true);
  },

  async getAllUsers(): Promise<UserProfile[]> {
    try {
      const list = await storeList(USERS, { authRequired: true });
      return list
        .map(mapUser)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching all users:', error);
      return [];
    }
  },

  async updateUserRole(uid: string, role: UserRole): Promise<void> {
    await storeUpdate(USERS, uid, { role });
  },

  async registerEducatorRole(_uid: string): Promise<void> {
    throw new Error('Educator role assignment must be completed by an administrator.');
  },

  async getAllEducators(): Promise<UserProfile[]> {
    const users = await this.getAllUsers();
    return users.filter((u) => u.role === 'educator' || u.role === 'admin');
  },

  async getUserCart(uid: string): Promise<CartItem[]> {
    try {
      const doc = await storeGet(USERS, uid, { authRequired: true });
      const cart = doc?.cart;
      if (Array.isArray(cart)) {
        return cart.filter((item: any) => item && item.product && item.quantity > 0);
      }
      return [];
    } catch {
      return [];
    }
  },

  async saveUserCart(uid: string, items: CartItem[]): Promise<void> {
    try {
      const cleanCart = items.map((item) => ({
        quantity: Number(item.quantity) || 1,
        product: {
          id: item.product.id || '',
          name: item.product.name || '',
          slug: item.product.slug || '',
          price: Number(item.product.price) || 0,
          compareAtPrice: item.product.compareAtPrice ? Number(item.product.compareAtPrice) : null,
          currency: normalizeDisplayCurrency(item.product.currency),
          stock: Number(item.product.stock) || 0,
          status: item.product.status || 'published',
          thumbnail: item.product.thumbnail || '',
          categoryName: item.product.categoryName || '',
          categoryId: item.product.categoryId || '',
          sku: item.product.sku || '',
          shortDescription: item.product.shortDescription || '',
          description: item.product.description || '',
          createdAt: item.product.createdAt || '',
          updatedAt: item.product.updatedAt || '',
        },
      }));
      await storeSet(USERS, uid, { cart: cleanCart, cartUpdatedAt: new Date().toISOString() }, true);
    } catch (error) {
      console.warn('Error persisting user cart:', error);
    }
  },

  async clearUserCart(uid: string): Promise<void> {
    try {
      await storeSet(USERS, uid, { cart: [], cartUpdatedAt: new Date().toISOString() }, true);
    } catch (error) {
      console.warn('Error clearing user cart:', error);
    }
  },

  async getUserWishlist(uid: string): Promise<{ projectIds: string[]; productIds: string[] }> {
    try {
      const doc = await storeGet(USERS, uid, { authRequired: true });
      const wishlist = doc?.wishlist;
      if (wishlist && typeof wishlist === 'object') {
        return {
          projectIds: Array.isArray(wishlist.projectIds) ? wishlist.projectIds : [],
          productIds: Array.isArray(wishlist.productIds) ? wishlist.productIds : [],
        };
      }
      return { projectIds: [], productIds: [] };
    } catch {
      return { projectIds: [], productIds: [] };
    }
  },

  async saveUserWishlist(
    uid: string,
    wishlist: { projectIds: string[]; productIds: string[] }
  ): Promise<void> {
    try {
      await storeSet(
        USERS,
        uid,
        {
          wishlist: {
            projectIds: Array.isArray(wishlist.projectIds) ? wishlist.projectIds : [],
            productIds: Array.isArray(wishlist.productIds) ? wishlist.productIds : [],
            updatedAt: new Date().toISOString(),
          },
        },
        true
      );
    } catch (error) {
      console.warn('Error persisting user wishlist:', error);
    }
  },
};
