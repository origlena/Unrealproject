export const CANONICAL_SITE_URL = 'https://www.craftolearn.in';

const NOINDEX_EXACT_PATHS = new Set([
  '/admin',
  '/account',
  '/cart',
  '/checkout',
  '/login',
  '/signup',
  '/complete-profile',
  '/forgot-password',
  '/reset-password',
]);

const NOINDEX_PREFIXES = [
  '/api/',
  '/admin/',
  '/account/',
  '/pay/',
  '/orders/',
  '/order/',
  '/order-details/',
  '/order-confirmation/',
  '/order-confirmed/',
  '/order-kit/',
  '/direct-order/',
  '/track-order/',
  '/checkout/success/',
  '/certificate/',
  '/verify-certificate/',
  '/verify/',
];

export function normalizeCanonicalSiteUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return CANONICAL_SITE_URL;

  let candidate = trimmed;
  if (/^http:\/\//i.test(candidate)) {
    candidate = `https://${candidate.slice('http://'.length)}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();

    if (
      !host ||
      host.endsWith('.vercel.app') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return CANONICAL_SITE_URL;
    }

    if (host === 'craftolearn.in') {
      return CANONICAL_SITE_URL;
    }

    return `https://${host}${parsed.port ? `:${parsed.port}` : ''}`;
  } catch {
    return CANONICAL_SITE_URL;
  }
}

export function getCanonicalSiteUrl(): string {
  return normalizeCanonicalSiteUrl(
    process.env.SITE_URL || process.env.APP_URL || process.env.VITE_SITE_URL
  );
}

export function isVercelPreviewHost(hostHeader?: string | string[] | null): boolean {
  const raw = Array.isArray(hostHeader) ? hostHeader.join(',') : String(hostHeader || '');
  return raw
    .split(',')
    .some((entry) => {
      const host = entry.trim().split(':')[0].toLowerCase();
      return host.endsWith('.vercel.app');
    });
}

export function isNonCanonicalStagingHost(hostHeader?: string | string[] | null): boolean {
  const raw = Array.isArray(hostHeader) ? hostHeader.join(',') : String(hostHeader || '');
  const hosts = raw
    .split(',')
    .map((entry) => entry.trim().split(':')[0].toLowerCase())
    .filter(Boolean);
  if (hosts.length === 0) return false;
  return hosts.some((host) => {
    if (host.endsWith('.vercel.app')) return true;
    if (
      host === 'craftolearn.in' ||
      host.endsWith('.craftolearn.in') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  });
}

export function isNoIndexPath(pathname: string): boolean {
  const withoutQuery = String(pathname || '/').split('?')[0].split('#')[0];
  const clean = withoutQuery.replace(/\/+$/, '') || '/';
  if (clean === '/api') return true;
  if (NOINDEX_EXACT_PATHS.has(clean)) return true;
  return NOINDEX_PREFIXES.some((prefix) => clean.startsWith(prefix));
}
