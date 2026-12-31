export type AnalyticsItemCategory = 'kit' | 'part';

export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_category: AnalyticsItemCategory;
  price: number;
  currency: 'INR';
  quantity?: number;
}

export interface AnalyticsItemSource {
  id?: string;
  productId?: string;
  item_id?: string;
  name?: string;
  title?: string;
  productName?: string;
  item_name?: string;
  productType?: string;
  product_type?: string;
  itemType?: string;
  item_type?: string;
  item_category?: string;
  price?: number;
  quantity?: number;
}

export interface AnalyticsCartLine {
  product: AnalyticsItemSource;
  quantity: number;
}

export interface AnalyticsOrderSource {
  id?: string;
  paymentStatus?: string;
  total?: number;
  shipping?: number;
  couponCode?: string | null;
  coupon_code?: string | null;
  coupon?: string | null;
  items?: AnalyticsItemSource[];
}

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

const PROD_HOSTNAME = 'www.craftolearn.in';
const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;
const GTM_SCRIPT_ID = 'craftolearn-gtm-script';
const PURCHASE_STORAGE_PREFIX = 'cl_gtm_purchased_';

const GTM_ID: string =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_GTM_ID
    ? String(import.meta.env.VITE_GTM_ID).trim()
    : '';

let gtmBooted = false;
let gtmScriptScheduled = false;
let lastTrackedPagePath: string | null = null;
const sessionPurchasedOrderIds = new Set<string>();

function normalizePath(raw: string): string {
  const withoutQuery = (raw || '/').split('?')[0].split('#')[0];
  return withoutQuery.replace(/\/+$/, '') || '/';
}

function isValidGtmId(id: string): boolean {
  return GTM_ID_PATTERN.test(id);
}

function isProductionHost(): boolean {
  return typeof window !== 'undefined' && window.location.hostname === PROD_HOSTNAME;
}

function isAdminPath(pathname: string): boolean {
  const normalized = normalizePath(pathname);
  return normalized === '/admin' || normalized.startsWith('/admin/');
}

function isGtmActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isValidGtmId(GTM_ID)) return false;
  if (!isProductionHost()) return false;
  if (isAdminPath(window.location.pathname)) return false;
  return true;
}

function toSafeAmount(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

function toSafeQuantity(raw: unknown, fallback = 1): number {
  const num = Math.floor(Number(raw));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return num;
}

function resolveItemCategory(source: AnalyticsItemSource): AnalyticsItemCategory {
  const candidate = String(
    source.item_category ?? source.productType ?? source.product_type ?? source.itemType ?? source.item_type ?? ''
  )
    .trim()
    .toLowerCase();
  return candidate === 'part' ? 'part' : 'kit';
}

function sanitizeCoupon(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toUpperCase();
  return clean ? clean : undefined;
}

function buildAnalyticsItem(source: AnalyticsItemSource, explicitQuantity?: number): AnalyticsItem | null {
  const itemId = String(source.item_id ?? source.productId ?? source.id ?? '').trim();
  const itemName = String(source.item_name ?? source.productName ?? source.name ?? source.title ?? '').trim();
  if (!itemId || !itemName) return null;

  const item: AnalyticsItem = {
    item_id: itemId,
    item_name: itemName,
    item_category: resolveItemCategory(source),
    price: toSafeAmount(source.price),
    currency: 'INR',
  };

  if (explicitQuantity !== undefined) {
    item.quantity = toSafeQuantity(explicitQuantity);
  } else if (source.quantity !== undefined) {
    item.quantity = toSafeQuantity(source.quantity);
  }

  return item;
}

function pushDataLayer(payload: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(payload);
}

function pushEcommerceEvent(event: string, ecommerce: Record<string, unknown>): void {
  // GA4 spec: clear previous ecommerce object before pushing the next one.
  pushDataLayer({ ecommerce: null });
  pushDataLayer({ event, ecommerce });
}

function injectGtmScriptDeferred(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || gtmScriptScheduled) return;
  if (document.getElementById(GTM_SCRIPT_ID)) {
    gtmScriptScheduled = true;
    return;
  }
  gtmScriptScheduled = true;

  const append = () => {
    if (document.getElementById(GTM_SCRIPT_ID)) return;
    const script = document.createElement('script');
    script.id = GTM_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(script);
  };

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(append, { timeout: 2500 });
  } else {
    globalThis.setTimeout(append, 1500);
  }
}

/**
 * Safely initializes Google Tag Manager strictly on https://www.craftolearn.in
 * when VITE_GTM_ID matches /^GTM-[A-Z0-9]+$/. Safe under React StrictMode.
 */
export function initGtm(): void {
  if (typeof window === 'undefined') return;
  if (!isValidGtmId(GTM_ID)) return;
  if (!isProductionHost()) return;
  if (gtmBooted || document.getElementById(GTM_SCRIPT_ID)) {
    gtmBooted = true;
    return;
  }

  gtmBooted = true;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    'gtm.start': Date.now(),
    event: 'gtm.js',
  });
  injectGtmScriptDeferred();
}

/**
 * Tracks a virtual SPA page view. Deduplicates consecutive identical paths,
 * ignores /admin routes, and omits query/hash strings to avoid leaking tokens.
 */
export function trackPageView(path: string, title: string): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizePath(path);

  if (isAdminPath(normalized)) {
    lastTrackedPagePath = null;
    return;
  }
  if (!isGtmActive()) return;
  if (lastTrackedPagePath === normalized) return;

  lastTrackedPagePath = normalized;
  pushDataLayer({
    event: 'page_view',
    page_path: normalized,
    page_location: `${window.location.origin}${normalized}`,
    page_title: String(title || document.title || '').trim(),
  });
}

/**
 * Tracks a product or project detail view (GA4 view_item).
 */
export function trackViewItem(source: AnalyticsItemSource): void {
  if (!isGtmActive()) return;
  const item = buildAnalyticsItem(source);
  if (!item) return;

  pushEcommerceEvent('view_item', {
    currency: 'INR',
    value: item.price,
    items: [item],
  });
}

/**
 * Tracks adding or incrementing an item in the cart (GA4 add_to_cart).
 */
export function trackAddToCart(source: AnalyticsItemSource, quantity: number = 1): void {
  if (!isGtmActive()) return;
  const safeQty = toSafeQuantity(quantity, 0);
  if (safeQty <= 0) return;

  const item = buildAnalyticsItem(source, safeQty);
  if (!item) return;

  pushEcommerceEvent('add_to_cart', {
    currency: 'INR',
    value: toSafeAmount(item.price * safeQty),
    items: [item],
  });
}

/**
 * Tracks removing or decrementing an item from the cart (GA4 remove_from_cart).
 */
export function trackRemoveFromCart(source: AnalyticsItemSource, quantity: number = 1): void {
  if (!isGtmActive()) return;
  const safeQty = toSafeQuantity(quantity, 0);
  if (safeQty <= 0) return;

  const item = buildAnalyticsItem(source, safeQty);
  if (!item) return;

  pushEcommerceEvent('remove_from_cart', {
    currency: 'INR',
    value: toSafeAmount(item.price * safeQty),
    items: [item],
  });
}

/**
 * Tracks entering checkout (GA4 begin_checkout).
 */
export function trackBeginCheckout(
  lines: AnalyticsCartLine[],
  value: number,
  coupon?: string | null
): void {
  if (!isGtmActive()) return;
  const items = lines
    .map((line) => buildAnalyticsItem(line.product, line.quantity))
    .filter((entry): entry is AnalyticsItem => entry !== null);
  if (items.length === 0) return;

  const cleanCoupon = sanitizeCoupon(coupon);
  pushEcommerceEvent('begin_checkout', {
    currency: 'INR',
    value: toSafeAmount(value),
    ...(cleanCoupon ? { coupon: cleanCoupon } : {}),
    items,
  });
}

/**
 * Tracks a confirmed paid purchase strictly once per order ID (GA4 purchase).
 * Never fires for pending, verification_pending, rejected, failed, or refunded orders.
 */
export function trackPurchaseOnce(order: AnalyticsOrderSource | null | undefined): void {
  if (!isGtmActive()) return;
  if (!order || !order.id) return;
  if (order.paymentStatus !== 'paid') return;

  const orderId = String(order.id).trim();
  if (!orderId) return;

  const storageKey = `${PURCHASE_STORAGE_PREFIX}${orderId}`;
  if (sessionPurchasedOrderIds.has(orderId)) return;

  try {
    if (window.localStorage.getItem(storageKey)) {
      sessionPurchasedOrderIds.add(orderId);
      return;
    }
  } catch {
    // Ignore storage access errors (private mode / quota).
  }

  const items = (Array.isArray(order.items) ? order.items : [])
    .map((entry) => buildAnalyticsItem(entry, entry.quantity))
    .filter((entry): entry is AnalyticsItem => entry !== null);

  const cleanCoupon = sanitizeCoupon(order.couponCode ?? order.coupon_code ?? order.coupon);

  sessionPurchasedOrderIds.add(orderId);
  try {
    window.localStorage.setItem(storageKey, '1');
  } catch {
    // Ignore storage access errors.
  }

  pushEcommerceEvent('purchase', {
    transaction_id: orderId,
    currency: 'INR',
    value: toSafeAmount(order.total),
    shipping: toSafeAmount(order.shipping),
    ...(cleanCoupon ? { coupon: cleanCoupon } : {}),
    items,
  });
}
