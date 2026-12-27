import type { Product, Project, Category } from '../../src/types/index.js';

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

export function resolveProductType(product: Record<string, any> | null | undefined): StoreProductType {
  if (!product) return 'part';
  const rawType = product.product_type ?? product.productType ?? product.data?.product_type ?? product.data?.productType;
  if (rawType === 'kit') return 'kit';
  const linkedSlug = product.linkedProjectSlug ?? product.data?.linkedProjectSlug;
  if (typeof linkedSlug === 'string' && linkedSlug.trim().length > 0) {
    return 'kit';
  }
  return 'part';
}

export function isProductKit(product: Record<string, any> | null | undefined): boolean {
  return resolveProductType(product) === 'kit';
}

export function isProductPart(product: Record<string, any> | null | undefined): boolean {
  return resolveProductType(product) === 'part';
}

export function extractProductSpecs(product: Record<string, any> | null | undefined, maxCount = 3): string[] {
  if (!product) return [];
  const specs: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (!clean || clean.length > 22) return;
    if (!specs.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      specs.push(clean);
    }
  };

  const rawSpecs = product.specs ?? product.data?.specs;
  if (Array.isArray(rawSpecs)) {
    for (const item of rawSpecs) {
      if (typeof item === 'string') pushUnique(item);
    }
  } else if (typeof rawSpecs === 'string') {
    for (const piece of rawSpecs.split(/[,|•·]/)) {
      pushUnique(piece);
    }
  }

  const rawTags = product.tags ?? product.data?.tags;
  if (Array.isArray(rawTags)) {
    for (const t of rawTags) {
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
    ];
    for (const [regex, label] of patterns) {
      const m = blob.match(regex);
      if (m) {
        pushUnique(label.startsWith('$1') ? m[1].toUpperCase() : label);
      }
      if (specs.length >= maxCount) break;
    }
  }

  if (specs.length === 0 && product.categoryName) {
    pushUnique(String(product.categoryName));
  }

  return specs.slice(0, maxCount);
}

export function classifyServerCatalog(
  rawProducts: Array<Record<string, any>>,
  rawProjects: Array<Record<string, any>>,
  rawCategories: Array<Record<string, any>> = []
) {
  const products = rawProducts.filter((p) => (p.status || 'published') === 'published');
  const projects = rawProjects.filter((p) => (p.status || 'published') === 'published');

  const productsById = new Map<string, Record<string, any>>();
  const productsBySlug = new Map<string, Record<string, any>>();
  const productsByProjectId = new Map<string, Record<string, any>>();

  for (const prod of products) {
    if (prod.id) productsById.set(String(prod.id), prod);
    if (prod.slug) productsBySlug.set(String(prod.slug), prod);
    if (prod.projectId) productsByProjectId.set(String(prod.projectId), prod);
  }

  const matchedProductIds = new Set<string>();
  const kits: KitCatalogEntry[] = [];

  for (const proj of projects) {
    const connected =
      (proj.productId ? productsById.get(String(proj.productId)) : undefined) ||
      productsByProjectId.get(String(proj.id)) ||
      (proj.slug ? productsBySlug.get(String(proj.slug)) : undefined);

    if (connected?.id) {
      matchedProductIds.add(String(connected.id));
    }

    const tags = Array.isArray(proj.skills) && proj.skills.length > 0
      ? proj.skills.slice(0, 3)
      : Array.isArray(proj.concepts)
      ? proj.concepts.slice(0, 3)
      : [];

    kits.push({
      key: `project:${proj.id}`,
      source: 'project',
      id: String(proj.id),
      slug: String(proj.slug || proj.id),
      title: String(proj.title || ''),
      shortDescription: String(proj.shortDescription || proj.description || ''),
      description: String(proj.description || ''),
      category: String(proj.category || connected?.categoryName || 'Project Kit'),
      difficulty: String(proj.difficulty || connected?.difficulty || 'Beginner'),
      estimatedBuildTime: String(proj.estimatedBuildTime || proj.estimatedTime || connected?.estimatedBuildTime || '45 mins'),
      image: String(proj.coverImage || proj.thumbnail || connected?.thumbnail || ''),
      price: typeof connected?.price === 'number' ? connected.price : typeof proj.price === 'number' ? proj.price : undefined,
      compareAtPrice: connected?.compareAtPrice ?? proj.compareAtPrice ?? proj.originalPrice,
      stock: typeof connected?.stock === 'number' ? connected.stock : typeof proj.stock === 'number' ? proj.stock : undefined,
      featured: Boolean(proj.featured || connected?.featured),
      hasLabGuide: true,
      labSlug: String(proj.slug || proj.id),
      productId: connected?.id ? String(connected.id) : proj.productId ? String(proj.productId) : undefined,
      projectId: String(proj.id),
      tags,
      rawProject: proj as Project,
      rawProduct: connected as Product | undefined,
      createdAt: String(proj.createdAt || ''),
    });
  }

  for (const prod of products) {
    if (!isProductKit(prod)) continue;
    if (matchedProductIds.has(String(prod.id))) continue;

    const linkedSlug = String(prod.linkedProjectSlug || prod.slug || prod.id);
    kits.push({
      key: `product-kit:${prod.id}`,
      source: 'product',
      id: String(prod.id),
      slug: String(prod.slug || prod.id),
      title: String(prod.name || ''),
      shortDescription: String(prod.shortDescription || prod.description || ''),
      description: String(prod.description || ''),
      category: String(prod.categoryName || 'Project Kit'),
      difficulty: String(prod.difficulty || 'Beginner'),
      estimatedBuildTime: String(prod.estimatedBuildTime || '45 mins'),
      image: String(prod.thumbnail || (Array.isArray(prod.images) ? prod.images[0] : '') || ''),
      price: typeof prod.price === 'number' ? prod.price : Number(prod.price) || 0,
      compareAtPrice: prod.compareAtPrice ? Number(prod.compareAtPrice) : undefined,
      stock: typeof prod.stock === 'number' ? prod.stock : 0,
      featured: Boolean(prod.featured),
      hasLabGuide: Boolean(prod.linkedProjectSlug || prod.projectId),
      labSlug: prod.linkedProjectSlug ? linkedSlug : undefined,
      productId: String(prod.id),
      projectId: prod.projectId ? String(prod.projectId) : undefined,
      tags: extractProductSpecs(prod, 3),
      rawProduct: prod as Product,
      createdAt: String(prod.createdAt || ''),
    });
  }

  const parts = products
    .filter((prod) => isProductPart(prod))
    .map((prod) => ({
      ...prod,
      productType: 'part' as const,
      product_type: 'part' as const,
      specs: extractProductSpecs(prod, 3),
    }));

  const partCategoryIds = new Set(parts.map((p: any) => String(p.categoryId || '')).filter(Boolean));
  const partCategoryNames = new Set(parts.map((p: any) => String(p.categoryName || '').toLowerCase()).filter(Boolean));

  const partCategories = (rawCategories as Category[]).filter((cat) => {
    const idMatch = cat.id && partCategoryIds.has(String(cat.id));
    const nameMatch = cat.name && partCategoryNames.has(cat.name.toLowerCase());
    return Boolean(idMatch || nameMatch);
  });

  return {
    kits,
    parts,
    partCategories,
  };
}
