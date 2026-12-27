import fs from 'fs';
import path from 'path';
import { CANONICAL_SITE_URL, getCanonicalSiteUrl, isNoIndexPath } from './siteUrl.js';

export { CANONICAL_SITE_URL };

export function resolveSiteBaseUrl(): string {
  return getCanonicalSiteUrl();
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
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

export const STATIC_SITEMAP_ENTRIES: StaticSitemapEntry[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/kits', changefreq: 'daily', priority: '0.95' },
  { path: '/parts', changefreq: 'daily', priority: '0.95' },
  { path: '/shop', changefreq: 'daily', priority: '0.9' },
  { path: '/projects', changefreq: 'weekly', priority: '0.85' },
  { path: '/learn', changefreq: 'weekly', priority: '0.85' },
  { path: '/about', changefreq: 'monthly', priority: '0.7' },
  { path: '/faq', changefreq: 'weekly', priority: '0.7' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
  { path: '/verify-certificate', changefreq: 'monthly', priority: '0.6' },
  { path: '/shipping', changefreq: 'monthly', priority: '0.5' },
  { path: '/returns', changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.4' },
  { path: '/terms', changefreq: 'yearly', priority: '0.4' },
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

function normalizeSafeHttpsImageUrl(baseUrl: string, raw?: string | null): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^https:\/\//i.test(val)) return val;
  if (val.startsWith('/') && !val.startsWith('//')) {
    return `${baseUrl}${val}`;
  }
  return null;
}

export function buildSitemapXml(params: {
  baseUrl?: string;
  products?: SitemapRecord[];
  projects?: SitemapRecord[];
  nowDate?: string;
}): string {
  const baseUrl = CANONICAL_SITE_URL;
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
    const safeImg = normalizeSafeHttpsImageUrl(baseUrl, image);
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
    const cleanPath = entry.path === '/' ? '/' : entry.path.replace(/\/+$/, '');
    pushUrl(`${baseUrl}${cleanPath}`, fallbackDate, entry.changefreq, entry.priority);
  }

  const seenProductSlugs = new Set<string>();
  for (const prod of params.products || []) {
    const slug = String(prod.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (!slug || seenProductSlugs.has(slug)) continue;
    seenProductSlugs.add(slug);
    pushUrl(
      `${baseUrl}/product/${encodeURIComponent(slug)}`,
      toIsoDate(prod.updatedAt, fallbackDate),
      'weekly',
      '0.85',
      prod.image,
      prod.title
    );
  }

  const seenProjectSlugs = new Set<string>();
  for (const proj of params.projects || []) {
    const slug = String(proj.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (!slug || seenProjectSlugs.has(slug)) continue;
    seenProjectSlugs.add(slug);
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

export function buildRobotsTxt(baseUrl?: string): string {
  const cleanBase = (baseUrl && !baseUrl.includes('.vercel.app')
    ? baseUrl
    : CANONICAL_SITE_URL
  ).replace(/\/+$/, '');
  return `User-agent: *
Allow: /
Allow: /assets/
Allow: /brand/
Disallow: /api/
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
  priceAmount?: number;
  priceCurrency?: string;
  structuredData?: Record<string, unknown> | null;
}

export function buildServerProductStructuredData(params: {
  name: string;
  description: string;
  canonicalUrl: string;
  categoryLabel: string;
  categoryPath: string;
  sku?: string;
  image?: string;
  price?: number;
  inStock?: boolean;
  isLearningKit?: boolean;
}): Record<string, unknown> {
  const imgUrl = params.image || `${CANONICAL_SITE_URL}/brand/og-cover.png`;
  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const productSchema: Record<string, unknown> = {
    '@type': 'Product',
    name: params.name,
    description: params.description,
    image: [imgUrl],
    sku: params.sku || params.canonicalUrl.split('/').pop() || 'craftolearn-item',
    mpn: params.sku || params.canonicalUrl.split('/').pop() || 'craftolearn-item',
    category: params.categoryLabel,
    brand: {
      '@type': 'Brand',
      name: 'CraftoLearn',
    },
    url: params.canonicalUrl,
  };

  if (typeof params.price === 'number' && params.price > 0) {
    const shippingRateValue = params.price >= 999 ? '0' : '79';
    productSchema.offers = {
      '@type': 'Offer',
      url: params.canonicalUrl,
      priceCurrency: 'INR',
      price: params.price,
      priceValidUntil,
      availability:
        params.inStock === false
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: shippingRateValue,
          currency: 'INR',
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'IN',
        },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: 0,
            maxValue: 1,
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: 2,
            maxValue: 5,
            unitCode: 'DAY',
          },
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'IN',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 10,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
    };
  }

  const graph: Record<string, unknown>[] = [
    productSchema,
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: params.categoryLabel,
          item: `${CANONICAL_SITE_URL}${params.categoryPath}`,
        },
        { '@type': 'ListItem', position: 3, name: params.name, item: params.canonicalUrl },
      ],
    },
  ];

  if (params.isLearningKit) {
    graph.push({
      '@type': 'LearningResource',
      name: `${params.name} — Interactive Digital Lab`,
      description: params.description,
      url: params.canonicalUrl,
      learningResourceType: 'Hands-on Hardware Build Guide',
      educationalLevel: 'School & Engineering Students',
      provider: {
        '@type': 'Organization',
        name: 'CraftoLearn',
        url: CANONICAL_SITE_URL,
      },
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export const STATIC_PAGE_META_MAP: Record<
  string,
  {
    title: string;
    description: string;
    collectionName?: string;
    learningResource?: boolean;
  }
> = {
  '/': {
    title: 'CraftoLearn — DIY Electronics Kits, Arduino & ESP32 India',
    description:
      'Buy pre-tested DIY electronics project kits, Arduino, ESP32, sensors & spare parts in India with step-by-step wiring, code & verified STEM certificates.',
  },
  '/kits': {
    title: 'DIY Electronics Project Kits India — Arduino & ESP32 | CraftoLearn',
    description:
      'Shop pre-tested Arduino, ESP32 IoT & robotics project kits with Digital Lab wiring guides, working code & verified STEM certificates across India.',
    collectionName: 'Complete Project Kits',
  },
  '/parts': {
    title: 'Electronic Components & Sensors Online India | CraftoLearn',
    description:
      'Buy genuine Arduino, ESP32 boards, ultrasonic & IR sensors, L298N motor drivers, breadboards & jumper wires in West Bengal & across India.',
    collectionName: 'Spare Parts & Electronic Components',
  },
  '/shop': {
    title: 'Shop DIY Electronics Kits & Spare Parts India | CraftoLearn',
    description:
      'Browse CraftoLearn complete STEM project kits, microcontrollers, sensors, actuators & bench-tested spare parts with fast Indian shipping.',
    collectionName: 'CraftoLearn Hardware Catalog',
  },
  '/projects': {
    title: 'STEM Project Guides & Science Fair Kits with Code | CraftoLearn',
    description:
      'Explore beginner to advanced Arduino, ESP32 IoT & school science fair project kits complete with tested wiring diagrams and firmware.',
    collectionName: 'STEM Project Guides',
  },
  '/learn': {
    title: 'Digital Lab — Interactive Arduino & ESP32 Guides | CraftoLearn',
    description:
      'Access step-by-step wiring pinouts, firmware code, troubleshooting & offline Workbench labs for CraftoLearn DIY electronics kits.',
    collectionName: 'Digital Lab & Learning Hub',
    learningResource: true,
  },
  '/about': {
    title: 'About CraftoLearn — Hands-On STEM Labs by Origlena Labs',
    description:
      'Learn how CraftoLearn empowers Indian students, schools & makers with bench-tested electronics kits, spare parts, and interactive Digital Labs.',
  },
  '/faq': {
    title: 'FAQ — Kits, Digital Lab, Shipping & Certificates | CraftoLearn',
    description:
      'Answers on CraftoLearn DIY electronics kits, QR Digital Lab guides, Indian shipping timelines, 10-day DOA replacements & certificates.',
  },
  '/contact': {
    title: 'Contact CraftoLearn Support — Kits, Orders & School Labs',
    description:
      'Reach the CraftoLearn hardware team for help with electronics kits, school bulk orders, order tracking, or Digital Lab access in India.',
  },
  '/verify-certificate': {
    title: 'Verify Official STEM Certificate | CraftoLearn',
    description:
      'Verify an official CraftoLearn student STEM innovation certificate online using its unique credential ID.',
  },
  '/shipping': {
    title: 'Shipping Policy — Delivery Across India | CraftoLearn',
    description:
      'Delivery zones, ₹999 free shipping threshold, dispatch times & tracking policies for CraftoLearn electronics kits and spare parts.',
  },
  '/returns': {
    title: 'Returns & Replacement Policy (10-Day DOA) | CraftoLearn',
    description:
      'CraftoLearn 10-day defective/DOA replacement policy, eligibility & maker hardware support for electronics kits and parts.',
  },
  '/privacy': {
    title: 'Privacy Policy | CraftoLearn',
    description:
      'How CraftoLearn collects, protects, and processes student account, address, and order data.',
  },
  '/terms': {
    title: 'Terms of Service | CraftoLearn',
    description:
      'Terms and conditions for CraftoLearn storefront orders, Digital Lab access, and STEM certificates.',
  },
};

export function injectRouteMetaIntoHtml(html: string, meta: DynamicPageMeta): string {
  const title = escapeHtmlAttr(meta.title);
  const desc = escapeHtmlAttr(meta.description);
  const canonical = escapeHtmlAttr(meta.canonicalUrl || `${CANONICAL_SITE_URL}/`);
  const ogImage = escapeHtmlAttr(meta.ogImage || `${CANONICAL_SITE_URL}/brand/og-cover.png`);
  const ogType = escapeHtmlAttr(meta.ogType || 'website');
  const robots = meta.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  let out = html;
  out = out.replace(/<html\s+lang="[^"]*"/i, '<html lang="en-IN"');
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${desc}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonical}" />`
  );
  out = out.replace(/<link\s+rel="alternate"\s+hreflang="[^"]*"\s+href="[^"]*"\s*\/?>\s*/gi, '');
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

  // Strip any previously injected dynamic page tags before appending fresh tags
  out = out.replace(/<meta\s+property="product:price:(?:amount|currency)"[^>]*>\s*/gi, '');
  out = out.replace(/<script\s+id="craftolearn-page-schema"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

  const extraHeadTags: string[] = [];
  if (!meta.noindex) {
    extraHeadTags.push(
      `    <link rel="alternate" hreflang="en-in" href="${canonical}" />`,
      `    <link rel="alternate" hreflang="x-default" href="${canonical}" />`
    );
  }
  if (ogType === 'product' && typeof meta.priceAmount === 'number' && meta.priceAmount > 0) {
    extraHeadTags.push(
      `    <meta property="product:price:amount" content="${escapeHtmlAttr(String(meta.priceAmount))}" />`,
      `    <meta property="product:price:currency" content="${escapeHtmlAttr(meta.priceCurrency || 'INR')}" />`
    );
  }
  if (meta.structuredData) {
    const safeJson = JSON.stringify(meta.structuredData).replace(/</g, '\\u003c');
    extraHeadTags.push(
      `    <script id="craftolearn-page-schema" type="application/ld+json">${safeJson}</script>`
    );
  }

  if (extraHeadTags.length > 0) {
    out = out.replace('</head>', `${extraHeadTags.join('\n')}\n  </head>`);
  }

  return out;
}

const FALLBACK_SPA_HTML = `<!doctype html>
<html lang="en-IN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India</title>
    <meta name="description" content="Buy pre-tested DIY electronics project kits, Arduino, ESP32, sensors &amp; spare parts in India with step-by-step wiring, code &amp; verified STEM certificates." />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
    <link rel="canonical" href="${CANONICAL_SITE_URL}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CraftoLearn" />
    <meta property="og:locale" content="en_IN" />
    <meta property="og:title" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India" />
    <meta property="og:description" content="Buy pre-tested DIY electronics project kits, Arduino, ESP32, sensors &amp; spare parts in India with step-by-step wiring, code &amp; verified STEM certificates." />
    <meta property="og:url" content="${CANONICAL_SITE_URL}/" />
    <meta property="og:image" content="${CANONICAL_SITE_URL}/brand/og-cover.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India" />
    <meta name="twitter:description" content="Buy pre-tested DIY electronics project kits, Arduino, ESP32, sensors &amp; spare parts in India." />
    <meta name="twitter:image" content="${CANONICAL_SITE_URL}/brand/og-cover.png" />
    <link rel="icon" type="image/png" sizes="48x48" href="/brand/favicon-48x48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/brand/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`;

export function loadDistIndexHtmlTemplate(overrideTemplate?: string): string {
  if (overrideTemplate) return overrideTemplate;
  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, 'utf-8');
      }
    } catch {
      // Try next candidate
    }
  }
  return FALLBACK_SPA_HTML;
}

export function buildStaticPageStructuredData(cleanPath: string): Record<string, unknown> | null {
  const preset = STATIC_PAGE_META_MAP[cleanPath];
  if (!preset) return null;
  const canonicalUrl = cleanPath === '/' ? `${CANONICAL_SITE_URL}/` : `${CANONICAL_SITE_URL}${cleanPath}`;

  if (preset.collectionName) {
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'CollectionPage',
        name: preset.collectionName,
        description: preset.description,
        url: canonicalUrl,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: preset.collectionName, item: canonicalUrl },
        ],
      },
    ];
    if (preset.learningResource) {
      graph.push({
        '@type': 'LearningResource',
        name: 'CraftoLearn Digital Lab',
        description: preset.description,
        url: canonicalUrl,
        learningResourceType: 'Interactive Hardware Tutorials & Wiring Guides',
        provider: {
          '@type': 'Organization',
          name: 'CraftoLearn',
          url: CANONICAL_SITE_URL,
        },
      });
    }
    return {
      '@context': 'https://schema.org',
      '@graph': graph,
    };
  }

  if (cleanPath === '/about') {
    return {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: preset.title,
      description: preset.description,
      url: canonicalUrl,
    };
  }

  if (cleanPath === '/contact') {
    return {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: preset.title,
      description: preset.description,
      url: canonicalUrl,
    };
  }

  return null;
}

export function isRoutePrivateNoIndex(cleanPath: string): boolean {
  return isNoIndexPath(cleanPath);
}
