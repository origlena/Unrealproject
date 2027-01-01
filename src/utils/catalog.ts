import type { Category, Product, Project } from '../types';

export type StoreProductType = 'kit' | 'part';

export interface KitCatalogEntry {
  key: string;
  source: 'project' | 'product';
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  category: string;
  difficulty: string;
  estimatedBuildTime: string;
  image: string;
  price?: number;
  compareAtPrice?: number;
  stock?: number;
  featured: boolean;
  hasLabGuide: boolean;
  labSlug?: string;
  productId?: string;
  projectId?: string;
  tags: string[];
  rawProject?: Project;
  rawProduct?: Product;
  createdAt: string;
}

export function safeString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

export function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function normalizeDisplayCurrency(value?: unknown): string {
  const raw = safeString(value).trim();
  if (!raw || /^(?:inr|rs\.?|rupees?)$/i.test(raw)) return '₹';
  return raw;
}

export function formatDisplayPrice(value: unknown, currency?: unknown): string {
  const symbol = normalizeDisplayCurrency(currency);
  const amount = Math.max(0, safeNumber(value, 0));
  return `${symbol}${amount.toLocaleString('en-IN')}`;
}

export function safeOptionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function safeTimestampMs(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function safeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (typeof item === 'number' || typeof item === 'boolean') return String(item);
        return '';
      })
      .filter((s) => s.length > 0);
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value
      .split(/[,|•·]/)
      .map((piece) => piece.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

/**
 * Safely normalizes mixed arrays (strings, numbers, { name, quantity }, { label/key/title, value })
 * into non-empty display strings, skipping null/undefined/invalid objects.
 */
export function normalizeItemList(raw: unknown): string[] {
  if (typeof raw === 'string') {
    return safeStringArray(raw);
  }
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: string[] = [];
  for (const item of raw) {
    if (item === null || item === undefined) continue;
    if (typeof item === 'string') {
      const text = item.trim();
      if (text) result.push(text);
    } else if (typeof item === 'number' || typeof item === 'boolean') {
      result.push(String(item));
    } else if (typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const name = safeString(obj.name ?? obj.title).trim();
      const qty = obj.quantity;
      if (name) {
        const qtyStr =
          qty !== undefined && qty !== null && String(qty).trim() !== ''
            ? ` (${String(qty).trim()})`
            : '';
        result.push(`${name}${qtyStr}`);
        continue;
      }
      const label = safeString(obj.label ?? obj.key).trim();
      const value = safeString(obj.value ?? obj.val).trim();
      if (label && value) {
        result.push(`${label}: ${value}`);
      } else if (value) {
        result.push(value);
      } else if (label) {
        result.push(label);
      }
    }
  }
  return result;
}

/**
 * Normalizes `specs` across any shape Supabase rows may contain:
 * - string[]
 * - comma/pipe/bullet delimited string
 * - array of { label/name/key, value } objects
 * - plain key-value object { voltage: '3.3V', protocol: 'I2C' }
 * - null / undefined
 */
export function normalizeSpecs(raw: unknown): string[] {
  const result: string[] = [];
  const push = (val: unknown) => {
    const text = safeString(val).trim();
    if (!text) return;
    if (!result.some((existing) => existing.toLowerCase() === text.toLowerCase())) {
      result.push(text);
    }
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' || typeof item === 'number') {
        push(item);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const label = safeString(obj.label ?? obj.name ?? obj.key).trim();
        const val = safeString(obj.value ?? obj.val).trim();
        if (val && label && label.length <= 10 && val.length <= 14) {
          push(`${label}: ${val}`);
        } else if (val) {
          push(val);
        } else if (label) {
          push(label);
        }
      }
    }
    return result;
  }

  if (typeof raw === 'string') {
    for (const piece of raw.split(/[,|•·]/)) {
      push(piece);
    }
    return result;
  }

  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const valStr = safeString(v).trim();
      const keyStr = safeString(k).trim();
      if (valStr && keyStr && keyStr.length <= 10 && valStr.length <= 14) {
        push(`${keyStr}: ${valStr}`);
      } else if (valStr) {
        push(valStr);
      } else if (keyStr) {
        push(keyStr);
      }
    }
  }

  return result;
}

export function normalizeTags(raw: unknown): string[] {
  return safeStringArray(raw);
}

type ProductLike = Partial<Product> & Record<string, any>;

export function resolveProductType(
  product: ProductLike | Partial<Product> | null | undefined
): StoreProductType {
  if (!product || typeof product !== 'object') return 'part';
  const rec = product as Record<string, unknown>;
  const rawType = safeString(rec.productType ?? rec.product_type).trim().toLowerCase();
  if (rawType === 'kit') return 'kit';
  if (safeString(rec.linkedProjectSlug).trim().length > 0) {
    return 'kit';
  }
  return 'part';
}

export function isProductKit(
  product: ProductLike | Partial<Product> | null | undefined
): boolean {
  return resolveProductType(product) === 'kit';
}

export function isProductPart(
  product: ProductLike | Partial<Product> | null | undefined
): boolean {
  return resolveProductType(product) === 'part';
}

export function extractProductSpecs(
  product: ProductLike | Partial<Product> | null | undefined,
  maxCount = 3
): string[] {
  if (!product || typeof product !== 'object') return [];
  const specs: string[] = [];

  const pushUnique = (val: unknown) => {
    const clean = safeString(val).trim();
    if (!clean || clean.length > 22) return;
    if (!specs.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      specs.push(clean);
    }
  };

  for (const s of normalizeSpecs(product.specs)) {
    pushUnique(s);
    if (specs.length >= maxCount) break;
  }

  if (specs.length < maxCount) {
    for (const t of normalizeTags(product.tags)) {
      pushUnique(t);
      if (specs.length >= maxCount) break;
    }
  }

  if (specs.length === 0) {
    const blob = `${safeString(product.name)} ${safeString(product.shortDescription)} ${safeString(product.description)}`;
    const patterns: Array<[RegExp, string]> = [
      [/\b(3\.3V|5V|12V|24V)\b/i, '$1'],
      [/\b(Wi-Fi|WiFi)\b/i, 'Wi-Fi'],
      [/\b(BLE|Bluetooth)\b/i, 'Bluetooth'],
      [/\b(USB-C|Type-C)\b/i, 'USB-C'],
      [/\b(I2C|SPI|UART|PWM)\b/i, '$1'],
      [/\b(GPIO|ADC)\b/i, '$1'],
      [/\b(ATmega328P|ESP32|RP2040|STM32)\b/i, '$1'],
    ];
    for (const [regex, label] of patterns) {
      const match = blob.match(regex);
      if (match && match[1]) {
        pushUnique(label === '$1' ? match[1].toUpperCase() : label);
      }
      if (specs.length >= maxCount) break;
    }
  }

  if (specs.length === 0) {
    const catName = safeString(product.categoryName).trim();
    if (catName) pushUnique(catName);
  }

  return specs.slice(0, maxCount);
}

export interface ClassifiedCatalog {
  kits: KitCatalogEntry[];
  parts: Product[];
  partCategories: Array<{ id: string; name: string; count: number }>;
  kitCategories: Array<{ id: string; name: string; count: number }>;
}

export function classifyCatalog(
  rawProducts: Product[],
  rawProjects: Project[],
  rawCategories: Category[] = []
): ClassifiedCatalog {
  const products = (Array.isArray(rawProducts) ? rawProducts : []).filter(
    (p): p is Product => Boolean(p && typeof p === 'object' && (p.status || 'published') === 'published')
  );
  const projects = (Array.isArray(rawProjects) ? rawProjects : []).filter(
    (p): p is Project => Boolean(p && typeof p === 'object' && (p.status || 'published') === 'published')
  );
  const safeCategories = (Array.isArray(rawCategories) ? rawCategories : []).filter(
    (c): c is Category => Boolean(c && typeof c === 'object')
  );

  const productsById = new Map<string, Product>();
  const productsBySlug = new Map<string, Product>();
  const productsByProjectId = new Map<string, Product>();

  for (const prod of products) {
    const prodId = safeString(prod.id).trim();
    const prodSlug = safeString(prod.slug).trim();
    const prodProjectId = safeString(prod.projectId).trim();
    if (prodId) productsById.set(prodId, prod);
    if (prodSlug) productsBySlug.set(prodSlug, prod);
    if (prodProjectId) productsByProjectId.set(prodProjectId, prod);
  }

  const matchedProductIds = new Set<string>();
  const kits: KitCatalogEntry[] = [];

  for (const proj of projects) {
    const projId = safeString(proj.id).trim();
    const projSlug = safeString(proj.slug).trim();
    const projProductId = safeString(proj.productId).trim();
    if (!projId && !projSlug) continue;

    const connected =
      (projProductId ? productsById.get(projProductId) : undefined) ||
      (projId ? productsByProjectId.get(projId) : undefined) ||
      (projSlug ? productsBySlug.get(projSlug) : undefined);

    if (connected && connected.id) {
      matchedProductIds.add(connected.id);
    }

    const skills = safeStringArray(proj.skills);
    const concepts = safeStringArray(proj.concepts);
    const tags = skills.length > 0 ? skills.slice(0, 3) : concepts.slice(0, 3);

    const resolvedSlug = projSlug || projId;
    kits.push({
      key: `project:${projId || resolvedSlug}`,
      source: 'project',
      id: projId || resolvedSlug,
      slug: resolvedSlug,
      title: safeString(proj.title, 'Untitled Kit'),
      shortDescription: safeString(proj.shortDescription) || safeString(proj.description),
      description: safeString(proj.description),
      category:
        safeString(proj.category).trim() ||
        safeString(connected?.categoryName).trim() ||
        'Project Kit',
      difficulty:
        safeString(proj.difficulty).trim() ||
        safeString(connected?.difficulty).trim() ||
        'Beginner',
      estimatedBuildTime:
        safeString(proj.estimatedBuildTime).trim() ||
        safeString(proj.estimatedTime).trim() ||
        safeString(connected?.estimatedBuildTime).trim() ||
        '45 mins',
      image:
        safeString(proj.coverImage).trim() ||
        safeString(proj.thumbnail).trim() ||
        safeString(connected?.thumbnail).trim(),
      price: connected ? safeNumber(connected.price, 0) : safeOptionalNumber(proj.price),
      compareAtPrice: connected
        ? safeOptionalNumber(connected.compareAtPrice)
        : safeOptionalNumber(proj.compareAtPrice ?? proj.originalPrice),
      stock: connected ? safeNumber(connected.stock, 0) : safeOptionalNumber(proj.stock),
      featured: Boolean(proj.featured || connected?.featured),
      hasLabGuide: true,
      labSlug: resolvedSlug,
      productId: safeString(connected?.id).trim() || projProductId || undefined,
      projectId: projId || undefined,
      tags,
      rawProject: proj,
      rawProduct: connected,
      createdAt: safeString(proj.createdAt),
    });
  }

  for (const prod of products) {
    if (!isProductKit(prod)) continue;
    const prodId = safeString(prod.id).trim();
    if (prodId && matchedProductIds.has(prodId)) continue;

    const prodSlug = safeString(prod.slug).trim() || prodId;
    const prodImages = Array.isArray(prod.images) ? prod.images : [];
    const firstImage = safeString(prodImages[0]).trim();

    kits.push({
      key: `product-kit:${prodId || prodSlug}`,
      source: 'product',
      id: prodId || prodSlug,
      slug: prodSlug,
      title: safeString(prod.name, 'Project Kit'),
      shortDescription: safeString(prod.shortDescription) || safeString(prod.description),
      description: safeString(prod.description),
      category: safeString(prod.categoryName).trim() || 'Project Kit',
      difficulty: safeString(prod.difficulty).trim() || 'Beginner',
      estimatedBuildTime: safeString(prod.estimatedBuildTime).trim() || '45 mins',
      image: safeString(prod.thumbnail).trim() || firstImage,
      price: safeNumber(prod.price, 0),
      compareAtPrice: safeOptionalNumber(prod.compareAtPrice),
      stock: safeNumber(prod.stock, 0),
      featured: Boolean(prod.featured),
      hasLabGuide: Boolean(
        safeString(prod.linkedProjectSlug).trim() || safeString(prod.projectId).trim()
      ),
      labSlug: safeString(prod.linkedProjectSlug).trim() || undefined,
      productId: prodId || undefined,
      projectId: safeString(prod.projectId).trim() || undefined,
      tags: extractProductSpecs(prod, 3),
      rawProduct: prod,
      createdAt: safeString(prod.createdAt),
    });
  }

  const parts: Product[] = products
    .filter((prod) => isProductPart(prod))
    .map((prod) => {
      const prodImages = Array.isArray(prod.images)
        ? prod.images.map((img) => safeString(img).trim()).filter(Boolean)
        : [];
      const resolvedId = safeString(prod.id).trim();
      const resolvedSlug = safeString(prod.slug).trim() || resolvedId;
      return {
        ...prod,
        id: resolvedId || resolvedSlug,
        slug: resolvedSlug,
        name: safeString(prod.name, 'Hardware Component'),
        shortDescription: safeString(prod.shortDescription),
        description: safeString(prod.description),
        price: safeNumber(prod.price, 0),
        compareAtPrice: safeOptionalNumber(prod.compareAtPrice),
        stock: safeNumber(prod.stock, 0),
        currency: normalizeDisplayCurrency(prod.currency),
        images: prodImages,
        thumbnail: safeString(prod.thumbnail).trim() || prodImages[0] || '',
        categoryId: safeString(prod.categoryId).trim(),
        categoryName: safeString(prod.categoryName).trim(),
        sku: safeString(prod.sku).trim(),
        createdAt: safeString(prod.createdAt),
        updatedAt: safeString(prod.updatedAt),
        productType: 'part' as const,
        specs: extractProductSpecs(prod, 3),
      };
    });

  // Dynamic part & kit categories (ONLY categories with >= 1 published item), matching admin sortOrder
  const categoryNameById = new Map<string, string>();
  const categoryOrderById = new Map<string, number>();
  const categoryOrderByName = new Map<string, number>();
  for (const cat of safeCategories) {
    const catId = safeString(cat.id).trim();
    const catName = safeString(cat.name).trim();
    const order = safeNumber((cat as any).sortOrder ?? (cat as any).sort_order ?? (cat as any).order, 999);
    if (catId && catName) categoryNameById.set(catId, catName);
    if (catId) categoryOrderById.set(catId, order);
    if (catName) categoryOrderByName.set(catName.toLowerCase(), order);
  }

  const getCategorySortOrder = (id: string, name: string) =>
    categoryOrderById.get(id) ?? categoryOrderByName.get(name.toLowerCase()) ?? 999;

  const partCatCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const part of parts) {
    const catId = safeString(part.categoryId).trim();
    const catName = safeString(part.categoryName).trim();
    const id = catId || (catName ? `name:${catName.toLowerCase()}` : '');
    const name = catName || (catId ? categoryNameById.get(catId) || '' : '');
    if (!id || !name) continue;
    const prev = partCatCounts.get(id);
    if (prev) {
      prev.count += 1;
    } else {
      partCatCounts.set(id, { id, name, count: 1 });
    }
  }

  const partCategories = Array.from(partCatCounts.values()).sort((a, b) => {
    const orderDiff = getCategorySortOrder(a.id, a.name) - getCategorySortOrder(b.id, b.name);
    if (orderDiff !== 0) return orderDiff;
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name);
  });

  const kitCatCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const kit of kits) {
    const name = safeString(kit.category).trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const prev = kitCatCounts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      kitCatCounts.set(key, { id: name, name, count: 1 });
    }
  }

  const kitCategories = Array.from(kitCatCounts.values()).sort((a, b) => {
    const orderDiff = getCategorySortOrder(a.id, a.name) - getCategorySortOrder(b.id, b.name);
    if (orderDiff !== 0) return orderDiff;
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name);
  });

  return {
    kits,
    parts,
    partCategories,
    kitCategories,
  };
}
