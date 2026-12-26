import {
  storeCreate,
  storeDelete,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Category } from '../types';
import { SwrCache } from '../utils/catalogCache';

const CATEGORIES = 'categories';
const categoriesCache = new SwrCache<Category[]>({
  ttlMs: 120_000,
  staleMs: 10 * 60_000,
});

const mapCategory = (data: Record<string, any>): Category => ({
  id: data.id || '',
  name: data.name || '',
  slug: data.slug || data.id || '',
  description: data.description || '',
  image: data.image || '',
  status: data.status || 'active',
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt,
});

export const categoryService = {
  getCachedCategories(): Category[] | null {
    return categoriesCache.peek();
  },

  invalidateCache(): void {
    categoriesCache.invalidate();
  },

  async getCategories(options?: { forceRefresh?: boolean }): Promise<Category[]> {
    try {
      return await categoriesCache.getOrFetch(
        async () => {
          const list = (await storeList(CATEGORIES)).map(mapCategory);
          return list.sort((a, b) => a.name.localeCompare(b.name));
        },
        { force: options?.forceRefresh }
      );
    } catch (error) {
      console.error('Error fetching categories:', error);
      return categoriesCache.peek() || [];
    }
  },

  async createCategory(data: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const created = await storeCreate(CATEGORIES, data);
    categoriesCache.invalidate();
    return created.id;
  },

  async updateCategory(id: string, data: Partial<Category>): Promise<void> {
    await storeUpdate(CATEGORIES, id, data);
    categoriesCache.invalidate();
  },

  async deleteCategory(id: string): Promise<void> {
    await storeDelete(CATEGORIES, id);
    categoriesCache.invalidate();
  },
};
