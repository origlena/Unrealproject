import {
  storeCreate,
  storeDelete,
  StoreDeleteResponse,
  storeGet,
  storeList,
  storeUpdate,
} from '../lib/supabaseStore';
import { apiRequest } from '../lib/api';
import { Product, ProductStatus, DifficultyLevel } from '../types';
import { doesRowMatchSlug, resolveCanonicalSlug } from '../config/slugAliases';
import { SwrCache } from '../utils/catalogCache';
import {
  normalizeDisplayCurrency,
  normalizeItemList,
  normalizeSpecs,
  normalizeTags,
  safeNumber,
  safeOptionalNumber,
  safeString,
  safeTimestampMs,
} from '../utils/catalog';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdminCatalogKit {
  id: string;
  productId: string;
  projectId: string | null;
  slug: string;
  linkedProjectSlug: string;
  sku: string;
  name: string;
  title: string;
  category: string;
  difficulty: string;
  status: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  featured: boolean;
  coverImage: string;
  shortDescription: string;
  description: string;
  targetAge: string;
  estimatedBuildTime: string;
  labSynced: boolean;
  labEnabled: boolean;
  moduleCount: number;
  kitContentsCount: number;
  modules: any[];
  project: Record<string, any> | null;
  product: Record<string, any>;
}

export interface SyncKitsResponse {
  ok: boolean;
  synced: number;
  skipped: number;
  errors: Array<{ productId: string; message: string }>;
  items: Array<{
    productId: string;
    projectId: string;
    slug: string;
    title: string;
    status: string;
    action: 'created' | 'updated';
  }>;
}

export const isUuidSlug = (val?: string | null): boolean =>
  typeof val === 'string' && UUID_REGEX.test(val.trim());

export const sanitizeProductSlugForWrite = (slug?: string | null, fallbackName?: string): string => {
  const clean = typeof slug === 'string' ? slug.trim() : '';
  if (clean && !isUuidSlug(clean)) return clean;
  const fromName = (fallbackName || '')
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return fromName || clean;
};

const PRODUCTS = 'products';
const publishedProductsCache = new SwrCache<Product[]>({
  ttlMs: 60_000,
  staleMs: 5 * 60_000,
});

export const normalizeProductRecord = (raw: Record<string, any>): Product => {
  const data = raw && typeof raw === 'object' ? raw : {};
  const images = Array.isArray(data.images)
    ? data.images.map((img) => safeString(img).trim()).filter(Boolean)
    : [];
  const rawType = safeString(data.productType ?? data.product_type).trim().toLowerCase();
  const normalizedType = rawType === 'kit' ? 'kit' : rawType === 'part' ? 'part' : undefined;
  const specs = normalizeSpecs(data.specs ?? data.specifications);
  const tags = normalizeTags(data.tags);
  const rawIncluded =
    Array.isArray(data.includedItems) && data.includedItems.length > 0
      ? data.includedItems
      : Array.isArray(data.boxContents) && data.boxContents.length > 0
        ? data.boxContents
        : data.includedItems ?? data.boxContents;

  const normalizedSlug = safeString(data.slug) || safeString(data.id);
  const rawThumb = safeString(data.thumbnail).trim() || images[0] || '';

  return {
    id: safeString(data.id),
    name: safeString(data.name, 'Hardware Component'),
    slug: normalizedSlug,
    shortDescription: safeString(data.shortDescription),
    description: safeString(data.description),
    price: Math.max(0, safeNumber(data.price, 0)),
    compareAtPrice: safeOptionalNumber(data.compareAtPrice),
    costPrice: safeOptionalNumber(data.costPrice),
    lowStockThreshold: Math.max(0, safeNumber(data.lowStockThreshold, 5)),
    currency: normalizeDisplayCurrency(data.currency),
    images,
    thumbnail: rawThumb,
    categoryId: safeString(data.categoryId),
    categoryName: safeString(data.categoryName || data.category),
    stock: Math.max(0, Math.floor(safeNumber(data.stock, 0))),
    sku: safeString(data.sku),
    status: (safeString(data.status, 'draft') as ProductStatus) || 'draft',
    difficulty: (safeString(data.difficulty, 'Beginner') as DifficultyLevel) || 'Beginner',
    estimatedBuildTime: safeString(data.estimatedBuildTime),
    recommendedClass: safeString(data.recommendedClass),
    learningOutcomes: normalizeItemList(data.learningOutcomes),
    includedItems: normalizeItemList(rawIncluded),
    projectId: safeString(data.projectId),
    linkedProjectSlug: safeString(data.linkedProjectSlug),
    productType: normalizedType,
    product_type: normalizedType,
    specs: specs.length > 0 ? specs : undefined,
    tags: tags.length > 0 ? tags : undefined,
    featured: Boolean(data.featured),
    conceptImage: Boolean(data.conceptImage ?? data.concept_image),
    createdAt: safeString(data.createdAt) || new Date().toISOString(),
    updatedAt: safeString(data.updatedAt) || new Date().toISOString(),
  };
};

const mapProduct = normalizeProductRecord;

const filterAndSortPublished = (
  products: Product[],
  options?: { categoryId?: string; limitCount?: number }
): Product[] => {
  if (!options?.categoryId && !options?.limitCount) {
    return products;
  }
  let list = [...products];
  if (options?.categoryId) {
    list = list.filter((p) => p.categoryId === options.categoryId);
  }
  list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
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
    if (!options?.categoryId && !options?.limitCount) {
      return cached;
    }
    return filterAndSortPublished(cached, options);
  },

  getCachedProductBySlug(slug: string): Product | null {
    const cached = publishedProductsCache.peek();
    if (!cached) return null;
    const raw = String(slug || '').trim();
    if (!raw) return null;
    const canonical = resolveCanonicalSlug('product', raw).toLowerCase();
    return (
      cached.find((p) => p.slug === raw || p.id === raw) ||
      cached.find((p) => doesRowMatchSlug('product', p as any, raw)) ||
      cached.find((p) => resolveCanonicalSlug('product', p.slug).toLowerCase() === canonical) ||
      null
    );
  },

  invalidateCache(): void {
    publishedProductsCache.invalidate();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage?.removeItem('cl_v6_catalog_swr_v1');
        window.sessionStorage?.removeItem('cl_v6_catalog_swr_v1');
        window.localStorage?.removeItem('cl_v4_catalog_swr_v1');
        window.sessionStorage?.removeItem('cl_v4_catalog_swr_v1');
      } catch {
        // Ignore storage errors
      }
    }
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
          return (Array.isArray(rows) ? rows : [])
            .filter((row) => Boolean(row && typeof row === 'object'))
            .map(mapProduct)
            .filter((p) => p.status === 'published')
            .sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
        },
        { force: options?.forceRefresh }
      );
      return filterAndSortPublished(products, options);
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
      const raw = String(slug || '').trim();
      if (!raw) return null;
      const canonical = resolveCanonicalSlug('product', raw).toLowerCase();
      const matchItem = (list: Product[]) =>
        list.find((p) => p.slug === raw || p.id === raw) ||
        list.find((p) => doesRowMatchSlug('product', p as any, raw)) ||
        list.find((p) => resolveCanonicalSlug('product', p.slug).toLowerCase() === canonical) ||
        null;
      const published = await this.getPublishedProducts();
      const hit = matchItem(published);
      if (hit) return hit;
      const all = (await storeList(PRODUCTS)).map(mapProduct);
      return matchItem(all);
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
    const safeSlug = sanitizeProductSlugForWrite(productData.slug, productData.name);
    const created = await storeCreate(PRODUCTS, {
      ...productData,
      ...(safeSlug ? { slug: safeSlug } : {}),
    });
    publishedProductsCache.invalidate();
    return created.id;
  },

  async updateProduct(id: string, productData: Partial<Product>): Promise<void> {
    const nextData: Partial<Product> = { ...productData };
    if (nextData.slug !== undefined) {
      const safeSlug = sanitizeProductSlugForWrite(nextData.slug, nextData.name);
      if (safeSlug && !isUuidSlug(safeSlug)) {
        nextData.slug = safeSlug;
      } else {
        delete nextData.slug;
      }
    }
    await storeUpdate(PRODUCTS, id, nextData);
    publishedProductsCache.invalidate();
  },

  async getAdminCatalogKits(): Promise<AdminCatalogKit[]> {
    const res = await apiRequest<{ ok: boolean; kits: AdminCatalogKit[] }>(
      '/api/admin/catalog/kits',
      { authRequired: true }
    );
    return Array.isArray(res?.kits) ? res.kits : [];
  },

  async syncKits(): Promise<SyncKitsResponse> {
    const res = await apiRequest<SyncKitsResponse>('/api/admin/catalog/sync-kits', {
      method: 'POST',
      authRequired: true,
    });
    publishedProductsCache.invalidate();
    return res;
  },

  async ensureKitProject(productId: string): Promise<{
    ok: boolean;
    productId: string;
    projectId: string;
    slug: string;
    action: 'created' | 'updated';
  }> {
    return apiRequest('/api/admin/catalog/kits/' + encodeURIComponent(productId) + '/ensure-project', {
      method: 'POST',
      authRequired: true,
    });
  },

  async updateStock(id: string, stock: number): Promise<void> {
    await storeUpdate(PRODUCTS, id, { stock });
    publishedProductsCache.invalidate();
  },

  async deleteProduct(id: string): Promise<StoreDeleteResponse> {
    const res = await storeDelete(PRODUCTS, id);
    this.invalidateCache();
    return res;
  },
};
