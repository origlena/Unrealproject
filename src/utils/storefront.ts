import type { Product, Project } from '../types';

export type DiscoveryChipId =
  | 'all'
  | 'arduino'
  | 'esp32'
  | 'robotics'
  | 'school'
  | 'exhibition';

export interface DiscoveryChip {
  id: DiscoveryChipId;
  label: string;
  query: string;
  keywords: string[];
}

export const DISCOVERY_CHIPS: DiscoveryChip[] = [
  { id: 'all', label: 'All Kits', query: '', keywords: [] },
  { id: 'arduino', label: 'Arduino', query: 'Arduino', keywords: ['arduino', 'uno', 'nano', 'mega', 'atmega'] },
  { id: 'esp32', label: 'ESP32 & IoT', query: 'ESP32', keywords: ['esp32', 'esp8266', 'iot', 'wifi', 'wi-fi', 'bluetooth', 'nodemcu', 'smart'] },
  { id: 'robotics', label: 'Robotics', query: 'Robotics', keywords: ['robot', 'robotics', 'car', 'rover', 'servo', 'motor', 'autonomous', 'line follower'] },
  { id: 'school', label: 'School / ATL', query: 'School', keywords: ['school', 'atl', 'beginner', 'starter', 'student', 'breadboard', 'led'] },
  { id: 'exhibition', label: 'Exhibition', query: 'Exhibition', keywords: ['exhibition', 'fair', 'ncsc', 'radar', 'inspire', 'science'] },
];

export interface UnifiedKitItem {
  key: string;
  productId?: string;
  projectId?: string;
  slug: string;
  href: string;
  kind: 'product' | 'project';
  title: string;
  category: string;
  image?: string;
  price?: number;
  compareAtPrice?: number;
  discountPercent: number;
  stock?: number;
  difficulty?: string;
  isTrending: boolean;
  isNew: boolean;
  specLabel: string;
  shortDesc: string;
  rawProduct?: Product;
  rawProject?: Project;
  searchBlob: string;
}

export function computeDiscountPercent(price?: number, compareAtPrice?: number): number {
  if (!price || !compareAtPrice || compareAtPrice <= price || price <= 0) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

export function extractPrimaryPlatformTag(text: string): string {
  const lower = (text || '').toLowerCase();
  if (lower.includes('esp32')) return 'ESP32';
  if (lower.includes('esp8266') || lower.includes('nodemcu')) return 'ESP8266';
  if (lower.includes('arduino')) return 'Arduino';
  if (lower.includes('raspberry') || lower.includes('pico')) return 'RP2040';
  if (lower.includes('radar') || lower.includes('ultrasonic')) return 'Sensor Kit';
  if (lower.includes('robot') || lower.includes('rover')) return 'Robotics';
  if (lower.includes('servo') || lower.includes('motor')) return 'Actuator';
  return 'Hardware Kit';
}

export function buildUnifiedCatalog(
  products: Product[],
  projects: Project[],
  nowMs: number = Date.now()
): UnifiedKitItem[] {
  const items: UnifiedKitItem[] = [];
  const usedProjectIds = new Set<string>();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  const projectById = new Map<string, Project>();
  projects.forEach((proj) => projectById.set(proj.id, proj));

  for (const prod of products) {
    const linkedProj = prod.projectId ? projectById.get(prod.projectId) : undefined;
    if (linkedProj) {
      usedProjectIds.add(linkedProj.id);
    }
    const createdMs = prod.createdAt ? new Date(prod.createdAt).getTime() : 0;
    const isNew = Boolean(createdMs && nowMs - createdMs <= thirtyDaysMs);
    const discountPercent = computeDiscountPercent(prod.price, prod.compareAtPrice);
    const searchBlob = [
      prod.name,
      prod.shortDescription,
      prod.description,
      prod.categoryName,
      linkedProj?.title,
      linkedProj?.category,
      ...(linkedProj?.concepts || []),
      ...(linkedProj?.skills || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    items.push({
      key: `prod:${prod.id}`,
      productId: prod.id,
      projectId: linkedProj?.id,
      slug: prod.slug,
      href: `/product/${prod.slug}`,
      kind: 'product',
      title: prod.name,
      category: prod.categoryName || linkedProj?.category || 'STEM Hardware',
      image: prod.thumbnail || prod.images?.[0] || linkedProj?.coverImage || linkedProj?.thumbnail,
      price: prod.price,
      compareAtPrice: prod.compareAtPrice,
      discountPercent,
      stock: prod.stock,
      difficulty: prod.difficulty || linkedProj?.difficulty,
      isTrending: Boolean(prod.featured || linkedProj?.featured),
      isNew,
      specLabel: extractPrimaryPlatformTag(`${prod.name} ${prod.categoryName || ''} ${prod.shortDescription || ''}`),
      shortDesc: prod.shortDescription || prod.description || '',
      rawProduct: prod,
      rawProject: linkedProj,
      searchBlob,
    });
  }

  for (const proj of projects) {
    if (usedProjectIds.has(proj.id)) continue;
    const createdMs = proj.createdAt ? new Date(proj.createdAt).getTime() : 0;
    const isNew = Boolean(createdMs && nowMs - createdMs <= thirtyDaysMs);
    const searchBlob = [
      proj.title,
      proj.shortDescription,
      proj.description,
      proj.category,
      ...(proj.concepts || []),
      ...(proj.skills || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    items.push({
      key: `proj:${proj.id}`,
      projectId: proj.id,
      slug: proj.slug,
      href: `/projects/${proj.slug}`,
      kind: 'project',
      title: proj.title,
      category: proj.category || 'Project Kit',
      image: proj.coverImage || proj.thumbnail,
      price: undefined,
      compareAtPrice: undefined,
      discountPercent: 0,
      stock: undefined,
      difficulty: proj.difficulty,
      isTrending: Boolean(proj.featured),
      isNew,
      specLabel: extractPrimaryPlatformTag(`${proj.title} ${proj.category || ''} ${(proj.concepts || []).join(' ')} ${(proj.skills || []).join(' ')}`),
      shortDesc: proj.shortDescription || proj.description || '',
      rawProject: proj,
      searchBlob,
    });
  }

  return items;
}

export function filterUnifiedCatalog(
  items: UnifiedKitItem[],
  searchQuery: string,
  chipId: DiscoveryChipId
): UnifiedKitItem[] {
  const q = searchQuery.trim().toLowerCase();
  const chip = DISCOVERY_CHIPS.find((c) => c.id === chipId);

  return items.filter((item) => {
    const matchesQuery = !q || item.searchBlob.includes(q);
    const matchesChip =
      !chip ||
      chip.id === 'all' ||
      chip.keywords.some((kw) => item.searchBlob.includes(kw));
    return matchesQuery && matchesChip;
  });
}

export interface HomepageSections {
  trending: UnifiedKitItem[];
  deals: UnifiedKitItem[];
}

/**
 * Curates homepage carousels without repeating identical products across
 * sections when the catalog is small.
 */
export function partitionHomepageSections(
  items: UnifiedKitItem[],
  maxTrending = 8
): HomepageSections {
  const sortedByDeals = [...items]
    .filter((i) => i.discountPercent > 0)
    .sort((a, b) => b.discountPercent - a.discountPercent);

  const sortedByTrending = [...items].sort((a, b) => {
    if (a.isTrending !== b.isTrending) return a.isTrending ? -1 : 1;
    if (Boolean(a.price) !== Boolean(b.price)) return a.price ? -1 : 1;
    if (a.discountPercent !== b.discountPercent) return b.discountPercent - a.discountPercent;
    return 0;
  });

  // If total catalog is small (<= 6), strictly avoid duplicating cards between
  // Trending and Deals: reserve up to 2 discounted kits for Deals, put the rest in Trending.
  if (items.length <= 6 && sortedByDeals.length > 0) {
    const reservedDeals = sortedByDeals.slice(0, Math.min(2, Math.max(1, sortedByDeals.length - (items.length <= 2 ? 1 : 0))));
    const dealKeys = new Set(reservedDeals.map((d) => d.key));
    const trending = sortedByTrending.filter((item) => !dealKeys.has(item.key)).slice(0, maxTrending);
    return {
      trending: trending.length > 0 ? trending : sortedByTrending.slice(0, maxTrending),
      deals: trending.length > 0 ? reservedDeals : [],
    };
  }

  const trending = sortedByTrending.slice(0, maxTrending);
  const trendingKeys = new Set(trending.map((t) => t.key));
  const uniqueDeals = sortedByDeals.filter((d) => !trendingKeys.has(d.key));

  return {
    trending,
    deals: uniqueDeals.slice(0, 4),
  };
}

export function shouldHideMobileBottomNav(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return (
    path === '/checkout' ||
    path.startsWith('/pay/') ||
    path === '/login' ||
    path === '/signup' ||
    path === '/complete-profile' ||
    path === '/forgot-password' ||
    path === '/reset-password' ||
    path.startsWith('/admin')
  );
}

export function shouldShowWhatsAppFab(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (path.startsWith('/admin') || path.startsWith('/pay/') || path === '/checkout') {
    return false;
  }
  return true;
}

export function shouldShowMiniCart(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return (
    path === '/' ||
    path === '/kits' ||
    path === '/parts' ||
    path === '/shop' ||
    path === '/projects'
  );
}

const FOOTER_ALLOWED_EXACT_PATHS = new Set([
  '/',
  '/kits',
  '/parts',
  '/guides',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/shipping',
  '/returns',
  '/faq',
  '/verify-certificate',
]);

export function shouldShowFooter(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (FOOTER_ALLOWED_EXACT_PATHS.has(path)) {
    return true;
  }
  if (
    path.startsWith('/verify-certificate/') ||
    path.startsWith('/guides/') ||
    path.startsWith('/kits/') ||
    path.startsWith('/parts/') ||
    path.startsWith('/product/') ||
    path.startsWith('/products/') ||
    path.startsWith('/projects/')
  ) {
    return true;
  }
  return false;
}

export function shouldShowNavbarSearch(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return (
    path === '/' ||
    path === '/kits' ||
    path === '/parts' ||
    path === '/shop'
  );
}

export function getTechPills(specLabel: string, difficulty?: string, hasGuide = true): string[] {
  const pills: string[] = [];
  if (specLabel) pills.push(specLabel);
  if (difficulty) pills.push(difficulty);
  if (hasGuide && pills.length < 3) pills.push('Code + Guide');
  return pills.slice(0, 2);
}

export function getInitialQueryParam(search: string, key: string): string {
  try {
    const params = new URLSearchParams(search || '');
    return params.get(key) || '';
  } catch {
    return '';
  }
}

export type CheckoutPaymentMode = 'upi_app' | 'qr' | 'utr';

/**
 * Resolves a safe same-origin relative return path from `?next=` (or legacy `?redirect=`).
 * Rejects protocol-relative URLs, backslashes, control chars, and auth loop targets.
 */
export function getSafeNextPath(search: string): string | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = params.get('next') || params.get('redirect') || '';
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (!trimmed.startsWith('/')) return null;
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    const pathOnly = trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    if (
      pathOnly === '/login' ||
      pathOnly === '/signup' ||
      pathOnly === '/complete-profile' ||
      pathOnly === '/forgot-password' ||
      pathOnly === '/reset-password'
    ) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export function buildAuthUrl(
  base: '/login' | '/signup' | '/forgot-password',
  nextPath?: string | null,
  emailPrefill?: string | null
): string {
  const params = new URLSearchParams();
  if (nextPath) {
    const safe = getSafeNextPath(`?next=${encodeURIComponent(nextPath)}`);
    if (safe) params.set('next', safe);
  }
  const cleanEmail = String(emailPrefill || '').trim().toLowerCase();
  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    params.set('email', cleanEmail);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getEmailPrefill(search: string): string {
  try {
    const raw = new URLSearchParams(search || '').get('email') || '';
    const cleaned = raw.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned) ? cleaned : '';
  } catch {
    return '';
  }
}

/**
 * Strips spaces, dashes, +91, 91, or leading 0 from pasted Indian mobile numbers
 * and returns up to 10 local digits plus validity flag.
 */
export function normalizeIndianMobileInput(raw: string): {
  digits: string;
  isValid: boolean;
  formatted: string;
} {
  let numeric = String(raw || '').replace(/\D+/g, '');
  if (numeric.length > 10 && numeric.startsWith('91')) {
    numeric = numeric.slice(2);
  } else if (numeric.length > 10 && numeric.startsWith('0')) {
    numeric = numeric.slice(1);
  }
  if (numeric.length > 10) {
    numeric = numeric.slice(-10);
  }
  const isValid = /^[6-9]\d{9}$/.test(numeric);
  const formatted =
    numeric.length > 5 ? `${numeric.slice(0, 5)} ${numeric.slice(5)}` : numeric;
  return { digits: numeric, isValid, formatted };
}

/**
 * Clamps a cart item quantity strictly to an integer within [0, max(0, floor(stock))].
 */
export function clampCartQuantity(quantity: number, stock: number): number {
  const safeStock = Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0;
  if (safeStock === 0) return 0;
  const safeQty = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
  if (safeQty <= 0) return 0;
  return Math.min(safeStock, safeQty);
}

export function parseCheckoutPaymentMode(search: string): CheckoutPaymentMode {
  const raw = getInitialQueryParam(search, 'mode').toLowerCase();
  if (raw === 'qr') return 'qr';
  if (raw === 'utr') return 'utr';
  return 'upi_app';
}

