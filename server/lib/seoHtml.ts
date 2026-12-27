export const CANONICAL_SITE_URL = 'https://www.craftolearn.in';

export function resolveSiteBaseUrl(): string {
  const raw = String(process.env.SITE_URL || process.env.APP_URL || CANONICAL_SITE_URL).trim();
  if (!raw) return CANONICAL_SITE_URL;
  return raw.replace(/\/+$/, '');
}

export function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtmlAttr(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SitemapRecord {
  slug?: string | null;
  updatedAt?: string | null;
  title?: string | null;
  image?: string | null;
}

interface StaticSitemapEntry {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

export const STATIC_SITEMAP_ENTRIES: StaticSitemapEntry[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/kits', changefreq: 'daily', priority: '0.95' },
  { path: '/parts', changefreq: 'daily', priority: '0.95' },
  { path: '/shop', changefreq: 'daily', priority: '0.9' },
  { path: '/projects', changefreq: 'weekly', priority: '0.85' },
  { path: '/learn', changefreq: 'weekly', priority: '0.85' },
  { path: '/verify-certificate', changefreq: 'weekly', priority: '0.6' },
  { path: '/about', changefreq: 'monthly', priority: '0.6' },
  { path: '/faq', changefreq: 'monthly', priority: '0.6' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
  { path: '/shipping', changefreq: 'monthly', priority: '0.5' },
  { path: '/returns', changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.4' },
  { path: '/terms', changefreq: 'monthly', priority: '0.4' },
];

function toIsoDate(value?: string | null, fallbackDate?: string): string {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
  }
  return fallbackDate || new Date().toISOString().split('T')[0];
}

function normalizeSafeUrl(baseUrl: string, raw?: string | null): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('/')) return `${baseUrl}${val}`;
  return null;
}

export function buildSitemapXml(params: {
  baseUrl: string;
  products?: SitemapRecord[];
  projects?: SitemapRecord[];
  nowDate?: string;
}): string {
  const baseUrl = (params.baseUrl || CANONICAL_SITE_URL).replace(/\/+$/, '');
  const fallbackDate = params.nowDate || new Date().toISOString().split('T')[0];
  const seen = new Set<string>();
  const urlBlocks: string[] = [];

  const pushUrl = (
    loc: string,
    lastmod: string,
    changefreq: string,
    priority: string,
    image?: string | null,
    imageTitle?: string | null
  ) => {
    if (seen.has(loc)) return;
    seen.add(loc);
    const safeImg = normalizeSafeUrl(baseUrl, image);
    const imageXml = safeImg
      ? `\n    <image:image>\n      <image:loc>${escapeXml(safeImg)}</image:loc>${
          imageTitle ? `\n      <image:title>${escapeXml(imageTitle)}</image:title>` : ''
        }\n    </image:image>`
      : '';
    urlBlocks.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${imageXml}
  </url>`);
  };

  for (const entry of STATIC_SITEMAP_ENTRIES) {
    pushUrl(`${baseUrl}${entry.path}`, fallbackDate, entry.changefreq, entry.priority);
  }

  for (const prod of params.products || []) {
    const slug = String(prod.slug || '').trim().replace(/^\/+/, '');
    if (!slug) continue;
    pushUrl(
      `${baseUrl}/product/${encodeURIComponent(slug)}`,
      toIsoDate(prod.updatedAt, fallbackDate),
      'weekly',
      '0.85',
      prod.image,
      prod.title
    );
  }

  for (const proj of params.projects || []) {
    const slug = String(proj.slug || '').trim().replace(/^\/+/, '');
    if (!slug) continue;
    pushUrl(
      `${baseUrl}/projects/${encodeURIComponent(slug)}`,
      toIsoDate(proj.updatedAt, fallbackDate),
      'weekly',
      '0.85',
      proj.image,
      proj.title
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlBlocks.join('\n')}
</urlset>`;
}

export function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = (baseUrl || CANONICAL_SITE_URL).replace(/\/+$/, '');
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /account
Disallow: /cart
Disallow: /checkout
Disallow: /pay
Disallow: /orders
Disallow: /order-confirmation
Disallow: /login
Disallow: /signup
Disallow: /forgot-password
Disallow: /reset-password
Disallow: /api/

Sitemap: ${cleanBase}/sitemap.xml
`;
}

export interface DynamicPageMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage?: string;
  ogType?: 'website' | 'product' | 'article';
  noindex?: boolean;
}

export function injectRouteMetaIntoHtml(html: string, meta: DynamicPageMeta): string {
  const title = escapeHtmlAttr(meta.title);
  const desc = escapeHtmlAttr(meta.description);
  const canonical = escapeHtmlAttr(meta.canonicalUrl);
  const ogImage = escapeHtmlAttr(meta.ogImage || `${CANONICAL_SITE_URL}/brand/og-cover.png`);
  const ogType = escapeHtmlAttr(meta.ogType || 'website');
  const robots = meta.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${desc}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonical}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${ogType}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${title}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${desc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonical}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${ogImage}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${title}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${desc}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${ogImage}" />`
  );

  if (/<meta\s+name="robots"/i.test(out)) {
    out = out.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${robots}" />`
    );
  } else {
    out = out.replace('</head>', `    <meta name="robots" content="${robots}" />\n  </head>`);
  }

  return out;
}
