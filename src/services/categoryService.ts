import {
  storeCreate,
  storeDelete,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Category } from '../types';

const CATEGORIES = 'categories';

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
  async getCategories(): Promise<Category[]> {
    try {
      const list = (await storeList(CATEGORIES)).map(mapCategory);
      return list.sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
      console.error('Error fetching categories:', error);
      return [];
    }
  },

  async createCategory(data: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const created = await storeCreate(CATEGORIES, data);
    return created.id;
  },

  async updateCategory(id: string, data: Partial<Category>): Promise<void> {
    await storeUpdate(CATEGORIES, id, data);
  },

  async deleteCategory(id: string): Promise<void> {
    await storeDelete(CATEGORIES, id);
  },
};
