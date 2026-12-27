const prefetchedKeys = new Set<string>();
const prefetchedImages = new Set<string>();

function runOnce(key: string, loader: () => Promise<unknown>): void {
  if (prefetchedKeys.has(key)) return;
  prefetchedKeys.add(key);
  loader().catch(() => {
    prefetchedKeys.delete(key);
  });
}

export function prefetchImage(imageUrl?: string | null): void {
  if (typeof window === 'undefined' || !imageUrl) return;
  const trimmed = imageUrl.trim();
  if (!trimmed || prefetchedImages.has(trimmed)) return;
  prefetchedImages.add(trimmed);
  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = trimmed;
}

/**
 * Warms the lazy route bundle (and optional primary hero image) ahead of navigation
 * when the user hovers, points, focuses, or touches a navigation link/card.
 */
export function prefetchRoute(path: string, imageUrl?: string | null): void {
  if (typeof window === 'undefined') return;
  const clean = (path || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

  if (imageUrl) {
    prefetchImage(imageUrl);
  }

  if (clean === '/kits' || clean === '/projects') {
    runOnce('route:kits', () => import('../pages/KitsPage'));
    runOnce('route:projects', () => import('../pages/ProjectsPage'));
    return;
  }

  if (clean === '/parts') {
    runOnce('route:parts', () => import('../pages/PartsPage'));
    return;
  }

  if (clean === '/shop') {
    runOnce('route:shop', () => import('../pages/ShopPage'));
    return;
  }

  if (clean.startsWith('/projects/')) {
    runOnce('route:project-detail', () => import('../pages/ProjectDetailPage'));
    return;
  }

  if (clean.startsWith('/product/') || clean.startsWith('/products/')) {
    runOnce('route:product-detail', () => import('../pages/ProductDetailPage'));
    return;
  }

  if (clean === '/learn' || clean.startsWith('/learn/')) {
    runOnce('route:learn', () => import('../pages/LearnPage'));
    return;
  }

  if (clean === '/account' || clean.startsWith('/account/')) {
    runOnce('route:account', () => import('../pages/AccountPage'));
    return;
  }

  if (clean === '/cart') {
    runOnce('route:cart', () => import('../pages/CartPage'));
    return;
  }

  if (clean === '/checkout') {
    runOnce('route:checkout', () => import('../pages/CheckoutPage'));
    return;
  }

  if (clean === '/track-order' || clean.startsWith('/orders/')) {
    runOnce('route:track-order', () => import('../pages/TrackOrderPage'));
    return;
  }

  if (clean.startsWith('/admin')) {
    runOnce('route:admin', () => import('../pages/AdminPage'));
  }
}

export function getPrefetchHandlers(path: string, imageUrl?: string | null) {
  const trigger = () => prefetchRoute(path, imageUrl);
  return {
    onMouseEnter: trigger,
    onPointerEnter: trigger,
    onTouchStart: trigger,
    onFocus: trigger,
  };
}
