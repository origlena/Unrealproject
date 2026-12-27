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

export function resolveProductType(product: Partial<Product> & Record<string, any> | null | undefined): StoreProductType {
  if (!product) return 'part';
  const rawType = product.productType ?? product.product_type;
  if (rawType === 'kit') return 'kit';
  if (typeof product.linkedProjectSlug === 'string' && product.linkedProjectSlug.trim().length > 0) {
    return 'kit';
  }
  return 'part';
}

export function isProductKit(product: (Partial<Product> & Record<string, any>) | null | undefined): boolean {
  return resolveProductType(product) === 'kit';
}

export function isProductPart(product: (Partial<Product> & Record<string, any>) | null | undefined): boolean {
  return resolveProductType(product) === 'part';
}

export function extractProductSpecs(
  product: (Partial<Product> & Record<string, any>) | null | undefined,
  maxCount = 3
): string[] {
  if (!product) return [];
  const specs: string[] = [];

  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (!clean || clean.length > 22) return;
    if (!specs.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      specs.push(clean);
    }
  };

  if (Array.isArray(product.specs)) {
    for (const s of product.specs) {
      if (typeof s === 'string') pushUnique(s);
    }
  } else if (typeof product.specs === 'string') {
    for (const piece of (product.specs as string).split(/[,|•·]/)) {
      pushUnique(piece);
    }
  }

  if (Array.isArray(product.tags)) {
    for (const t of product.tags) {
      if (typeof t === 'string') pushUnique(t);
    }
  }

  if (specs.length === 0) {
    const blob = `${product.name || ''} ${product.shortDescription || ''} ${product.description || ''}`;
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
      if (match) {
        pushUnique(label === '$1' ? match[1].toUpperCase() : label);
      }
      if (specs.length >= maxCount) break;
    }
  }

  if (specs.length === 0 && product.categoryName) {
    pushUnique(product.categoryName);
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
  const products = (rawProducts || []).filter((p) => (p.status || 'published') === 'published');
  const projects = (rawProjects || []).filter((p) => (p.status || 'published') === 'published');

  const productsById = new Map<string, Product>();
  const productsBySlug = new Map<string, Product>();
  const productsByProjectId = new Map<string, Product>();

  for (const prod of products) {
    productsById.set(prod.id, prod);
    if (prod.slug) productsBySlug.set(prod.slug, prod);
    if (prod.projectId) productsByProjectId.set(prod.projectId, prod);
  }

  const matchedProductIds = new Set<string>();
  const kits: KitCatalogEntry[] = [];

  for (const proj of projects) {
    const connected =
      (proj.productId ? productsById.get(proj.productId) : undefined) ||
      productsByProjectId.get(proj.id) ||
      (proj.slug ? productsBySlug.get(proj.slug) : undefined);

    if (connected) {
      matchedProductIds.add(connected.id);
    }

    const tags =
      proj.skills && proj.skills.length > 0
        ? proj.skills.slice(0, 3)
        : proj.concepts && proj.concepts.length > 0
        ? proj.concepts.slice(0, 3)
        : [];

    kits.push({
      key: `project:${proj.id}`,
      source: 'project',
      id: proj.id,
      slug: proj.slug || proj.id,
      title: proj.title,
      shortDescription: proj.shortDescription || proj.description || '',
      description: proj.description || '',
      category: proj.category || connected?.categoryName || 'Project Kit',
      difficulty: proj.difficulty || connected?.difficulty || 'Beginner',
      estimatedBuildTime: proj.estimatedBuildTime || proj.estimatedTime || connected?.estimatedBuildTime || '45 mins',
      image: proj.coverImage || proj.thumbnail || connected?.thumbnail || '',
      price: connected ? connected.price : proj.price,
      compareAtPrice: connected?.compareAtPrice ?? proj.compareAtPrice ?? proj.originalPrice,
      stock: connected ? connected.stock : proj.stock,
      featured: Boolean(proj.featured || connected?.featured),
      hasLabGuide: true,
      labSlug: proj.slug || proj.id,
      productId: connected?.id || proj.productId || undefined,
      projectId: proj.id,
      tags,
      rawProject: proj,
      rawProduct: connected,
      createdAt: proj.createdAt,
    });
  }

  for (const prod of products) {
    if (!isProductKit(prod)) continue;
    if (matchedProductIds.has(prod.id)) continue;

    kits.push({
      key: `product-kit:${prod.id}`,
      source: 'product',
      id: prod.id,
      slug: prod.slug || prod.id,
      title: prod.name,
      shortDescription: prod.shortDescription || prod.description || '',
      description: prod.description || '',
      category: prod.categoryName || 'Project Kit',
      difficulty: prod.difficulty || 'Beginner',
      estimatedBuildTime: prod.estimatedBuildTime || '45 mins',
      image: prod.thumbnail || prod.images?.[0] || '',
      price: prod.price,
      compareAtPrice: prod.compareAtPrice,
      stock: prod.stock,
      featured: Boolean(prod.featured),
      hasLabGuide: Boolean(prod.linkedProjectSlug || prod.projectId),
      labSlug: prod.linkedProjectSlug || undefined,
      productId: prod.id,
      projectId: prod.projectId || undefined,
      tags: extractProductSpecs(prod, 3),
      rawProduct: prod,
      createdAt: prod.createdAt,
    });
  }

  const parts = products
    .filter((prod) => isProductPart(prod))
    .map((prod) => ({
      ...prod,
      productType: 'part' as const,
      specs: extractProductSpecs(prod, 3),
    }));

  // Dynamic part categories (ONLY categories with >= 1 published part)
  const categoryNameById = new Map<string, string>();
  for (const cat of rawCategories) {
    if (cat.id && cat.name) categoryNameById.set(cat.id, cat.name);
  }

  const partCatCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const part of parts) {
    const id = part.categoryId || (part.categoryName ? `name:${part.categoryName.toLowerCase()}` : '');
    const name = part.categoryName || (part.categoryId ? categoryNameById.get(part.categoryId) || '' : '');
    if (!id || !name) continue;
    const prev = partCatCounts.get(id);
    if (prev) {
      prev.count += 1;
    } else {
      partCatCounts.set(id, { id, name, count: 1 });
    }
  }

  const partCategories = Array.from(partCatCounts.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const kitCatCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const kit of kits) {
    const name = (kit.category || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const prev = kitCatCounts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      kitCatCounts.set(key, { id: name, name, count: 1 });
    }
  }

  const kitCategories = Array.from(kitCatCounts.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return {
    kits,
    parts,
    partCategories,
    kitCategories,
  };
}
