import {
  storeCreate,
  storeDelete,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Category } from '../types';
import { SwrCache } from '../utils/catalogCache';
import { safeString } from '../utils/catalog';

const CATEGORIES = 'categories';
const categoriesCache = new SwrCache<Category[]>({
  ttlMs: 120_000,
  staleMs: 10 * 60_000,
});

const mapCategory = (raw: Record<string, any>): Category => {
  const data = raw && typeof raw === 'object' ? raw : {};
  return {
    id: safeString(data.id),
    name: safeString(data.name),
    slug: safeString(data.slug) || safeString(data.id),
    description: safeString(data.description),
    image: safeString(data.image),
    status: safeString(data.status, 'active'),
    createdAt: safeString(data.createdAt) || new Date().toISOString(),
    updatedAt: safeString(data.updatedAt) || undefined,
  };
};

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
          const rows = await storeList(CATEGORIES);
          const list = (Array.isArray(rows) ? rows : [])
            .filter((row) => Boolean(row && typeof row === 'object'))
            .map(mapCategory);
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
