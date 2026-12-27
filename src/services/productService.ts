import {
  storeCreate,
  storeDelete,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { Product, ProductStatus, DifficultyLevel } from '../types';
import { SwrCache } from '../utils/catalogCache';

const PRODUCTS = 'products';
const publishedProductsCache = new SwrCache<Product[]>({
  ttlMs: 60_000,
  staleMs: 5 * 60_000,
});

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
  linkedProjectSlug: data.linkedProjectSlug || '',
  productType: data.productType || data.product_type || undefined,
  product_type: data.product_type || data.productType || undefined,
  specs: Array.isArray(data.specs) ? data.specs : undefined,
  tags: Array.isArray(data.tags) ? data.tags : undefined,
  featured: Boolean(data.featured),
  createdAt: data.createdAt || new Date().toISOString(),
  updatedAt: data.updatedAt || new Date().toISOString(),
});

const filterAndSortPublished = (
  products: Product[],
  options?: { categoryId?: string; limitCount?: number }
): Product[] => {
  let list = [...products];
  if (options?.categoryId) {
    list = list.filter((p) => p.categoryId === options.categoryId);
  }
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  if (options?.limitCount) {
    list = list.slice(0, options.limitCount);
  }
  return list;
};

export const productService = {
  getCachedPublishedProducts(options?: {
    categoryId?: string;
    limitCount?: number;
  }): Product[] | null {
    const cached = publishedProductsCache.peek();
    if (!cached) return null;
    return filterAndSortPublished(cached, options);
  },

  getCachedProductBySlug(slug: string): Product | null {
    const cached = publishedProductsCache.peek();
    if (!cached) return null;
    return cached.find((p) => p.slug === slug || p.id === slug) || null;
  },

  invalidateCache(): void {
    publishedProductsCache.invalidate();
  },

  async getPublishedProducts(options?: {
    categoryId?: string;
    limitCount?: number;
    forceRefresh?: boolean;
  }): Promise<Product[]> {
    try {
      const products = await publishedProductsCache.getOrFetch(
        async () => {
          const rows = await storeList(PRODUCTS);
          return rows
            .map(mapProduct)
            .filter((p) => p.status === 'published')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        },
        { force: options?.forceRefresh }
      );
      return filterAndSortPublished(products, options);
    } catch (error) {
      console.error('Error fetching published products:', error);
      return publishedProductsCache.peek() || [];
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
      const published = await this.getPublishedProducts();
      const hit = published.find((p) => p.slug === slug || p.id === slug);
      if (hit) return hit;
      const all = (await storeList(PRODUCTS)).map(mapProduct);
      return all.find((p) => p.slug === slug || p.id === slug) || null;
    } catch (error) {
      console.error('Error getting product by slug:', error);
      return null;
    }
  },

  async getProductById(id: string): Promise<Product | null> {
    try {
      const cached = publishedProductsCache.peek()?.find((p) => p.id === id);
      if (cached && publishedProductsCache.isFresh()) return cached;
      const doc = await storeGet(PRODUCTS, id);
      return doc ? mapProduct(doc) : cached || null;
    } catch (error) {
      console.error('Error getting product by id:', error);
      return null;
    }
  },

  async createProduct(productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const created = await storeCreate(PRODUCTS, productData);
    publishedProductsCache.invalidate();
    return created.id;
  },

  async updateProduct(id: string, productData: Partial<Product>): Promise<void> {
    await storeUpdate(PRODUCTS, id, productData);
    publishedProductsCache.invalidate();
  },

  async updateStock(id: string, stock: number): Promise<void> {
    await storeUpdate(PRODUCTS, id, { stock });
    publishedProductsCache.invalidate();
  },

  async deleteProduct(id: string): Promise<void> {
    await storeDelete(PRODUCTS, id);
    publishedProductsCache.invalidate();
  },
};
