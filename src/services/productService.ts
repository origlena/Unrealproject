import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Product, ProductStatus, DifficultyLevel } from '../types';

const PRODUCTS = 'products';

const mapProduct = (data: Record<string, any>): Product => ({
  id: data.id || '',
  name: data.name || '',
  slug: data.slug || data.id || '',
  shortDescription: data.shortDescription || '',
  description: data.description || '',
  price: Number(data.price) || 0,
  compareAtPrice: data.compareAtPrice ? Number(data.compareAtPrice) : undefined,
  costPrice: data.costPrice ? Number(data.costPrice) : undefined,
  lowStockThreshold: data.lowStockThreshold ? Number(data.lowStockThreshold) : 5,
  currency: data.currency || '₹',
  images: Array.isArray(data.images) ? data.images : [],
  thumbnail: data.thumbnail || (Array.isArray(data.images) && data.images[0]) || '',
  categoryId: data.categoryId || '',
  categoryName: data.categoryName || '',
  stock: typeof data.stock === 'number' ? data.stock : 0,
  sku: data.sku || '',
  status: (data.status as ProductStatus) || 'draft',
  difficulty: (data.difficulty as DifficultyLevel) || 'Beginner',
  estimatedBuildTime: data.estimatedBuildTime || '',
  recommendedClass: data.recommendedClass || '',
  learningOutcomes: Array.isArray(data.learningOutcomes) ? data.learningOutcomes : [],
  includedItems: Array.isArray(data.includedItems) ? data.includedItems : [],
  projectId: data.projectId || '',
  featured: Boolean(data.featured),
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

export const productService = {
  async getPublishedProducts(options?: {
    categoryId?: string;
    limitCount?: number;
  }): Promise<Product[]> {
    try {
      let products = (await storeList(PRODUCTS)).map(mapProduct).filter((p) => p.status === 'published');
      if (options?.categoryId) {
        products = products.filter((p) => p.categoryId === options.categoryId);
      }
      products.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      if (options?.limitCount) {
        products = products.slice(0, options.limitCount);
      }
      return products;
    } catch (error) {
      console.error('Error fetching published products:', error);
      return [];
    }
  },

  async getAllProducts(): Promise<Product[]> {
    try {
      const list = (await storeList(PRODUCTS, { authRequired: true })).map(mapProduct);
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      console.error('Error fetching all products:', error);
      return [];
    }
  },

  async getProductBySlug(slug: string): Promise<Product | null> {
    try {
      const all = (await storeList(PRODUCTS)).map(mapProduct);
      return all.find((p) => p.slug === slug || p.id === slug) || null;
    } catch (error) {
      console.error('Error getting product by slug:', error);
      return null;
    }
  },

  async getProductById(id: string): Promise<Product | null> {
    try {
      const doc = await storeGet(PRODUCTS, id);
      return doc ? mapProduct(doc) : null;
    } catch (error) {
      console.error('Error getting product by id:', error);
      return null;
    }
  },

  async createProduct(productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const created = await storeCreate(PRODUCTS, productData);
    return created.id;
  },

  async updateProduct(id: string, productData: Partial<Product>): Promise<void> {
    await storeUpdate(PRODUCTS, id, productData);
  },

  async updateStock(id: string, stock: number): Promise<void> {
    await storeUpdate(PRODUCTS, id, { stock });
  },

  async deleteProduct(id: string): Promise<void> {
    await storeDelete(PRODUCTS, id);
  },
};
