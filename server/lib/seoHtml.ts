import fs from 'fs';
import path from 'path';
import {
  ALL_SEO_CATEGORIES,
  BRAND_ALTERNATE_NAMES,
  BRAND_REGIONAL_DISPATCH,
  KIT_SEO_CATEGORIES,
  PART_SEO_CATEGORIES,
  SeoCategoryConfig,
} from '../../src/config/seoCategories.js';
import { CANONICAL_SITE_URL, getCanonicalSiteUrl, isNoIndexPath } from './siteUrl.js';
import {
  ComparisonGuideConfig,
  extractYouTubeVideoId,
  SEO_COMPARISON_GUIDES,
} from '../../src/config/seoComparisonGuides.js';
import {
  FREE_SHIPPING_THRESHOLD,
  getServerShippingScope,
  getShippingPolicyConfig,
  STANDARD_SHIPPING_FEE,
  STORE_RETURN_POLICY,
  STORE_SHIPPING_POLICY,
} from '../../src/utils/shipping.js';
import {
  isKnownCanonicalOrAliasSlug,
  resolveCanonicalSlug,
} from '../../src/config/slugAliases.js';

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

export function escapeHtmlText(value: unknown): string {
  return escapeHtmlAttr(value);
}

export interface SitemapRecord {
  slug?: string | null;
  updatedAt?: string | null;
  title?: string | null;
  image?: string | null;
}

export interface SeoCatalogProduct {
  id?: string;
  slug: string;
  name: string;
  description?: string;
  shortDescription?: string;
  category?: string;
  productType?: 'kit' | 'part';
  price?: number;
  compareAtPrice?: number;
  stock?: number;
  image?: string | null;
  sku?: string;
  updatedAt?: string | null;
  projectId?: string | null;
  reviewCount?: number;
  averageRating?: number;
  faqs?: Array<{ question: string; answer: string }>;
  boxContents?: string[];
  specs?: Array<{ label: string; value: string }>;
  idealFor?: string;
  videoUrl?: string;
  videoUploadDate?: string;
  gtin?: string;
  mpn?: string;
  relatedItems?: Array<{ title: string; slug: string; price?: number }>;
  status?: string;
}

export interface SeoCatalogProject {
  id?: string;
  slug: string;
  title: string;
  description?: string;
  shortDescription?: string;
  category?: string;
  difficulty?: string;
  estimatedTime?: string;
  image?: string | null;
  price?: number;
  stock?: number;
  updatedAt?: string | null;
  components?: Array<{ name: string; quantity?: string | number }>;
  faqs?: Array<{ question: string; answer: string }>;
  learningObjectives?: string[];
}

interface StaticSitemapEntry {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

export const STATIC_SITEMAP_ENTRIES: StaticSitemapEntry[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/kits', changefreq: 'daily', priority: '0.95' },
  ...KIT_SEO_CATEGORIES.map((c) => ({
    path: c.path,
    changefreq: 'daily' as const,
    priority: '0.9',
  })),
  { path: '/parts', changefreq: 'daily', priority: '0.95' },
  ...PART_SEO_CATEGORIES.map((c) => ({
    path: c.path,
    changefreq: 'daily' as const,
    priority: '0.9',
  })),
  { path: '/guides', changefreq: 'weekly', priority: '0.9' },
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

function toIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().split('T')[0];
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

const CONCEPT_PART_SVG_PATH_RE = /^(\/assets\/parts\/[a-z0-9-]+)\.svg$/i;

export function resolveMerchantFeedImageUrl(
  baseUrl: string,
  raw?: string | null
): string {
  const safe = normalizeSafeHttpsImageUrl(baseUrl, raw);
  if (!safe) return `${baseUrl}/brand/og-cover.png`;
  try {
    const parsed = new URL(safe);
    const sameOrigin = parsed.origin === new URL(baseUrl).origin;
    if (sameOrigin) {
      const partMatch = parsed.pathname.match(CONCEPT_PART_SVG_PATH_RE);
      if (partMatch) {
        return `${baseUrl}${partMatch[1]}.png`;
      }
    }
    if (/\.svg$/i.test(parsed.pathname)) {
      return `${baseUrl}/brand/og-cover.png`;
    }
  } catch {
    if (/\.svg(?:[?#]|$)/i.test(safe)) {
      return `${baseUrl}/brand/og-cover.png`;
    }
  }
  return safe;
}

export function normalizeSafeVideoUrl(raw?: string | null): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^https:\/\//i.test(val)) return val;
  return null;
}

export function buildSitemapXml(params: {
  baseUrl?: string;
  products?: SitemapRecord[];
  projects?: SitemapRecord[];
  guides?: SitemapRecord[];
  activeCategoryPaths?: string[] | Set<string>;
  hasGuides?: boolean;
  nowDate?: string;
}): string {
  const baseUrl = CANONICAL_SITE_URL;
  const seen = new Set<string>();
  const urlBlocks: string[] = [];
  const allSeoCategoryPaths = new Set(ALL_SEO_CATEGORIES.map((c) => c.path));
  const activeCatSet =
    params.activeCategoryPaths instanceof Set
      ? params.activeCategoryPaths
      : Array.isArray(params.activeCategoryPaths)
        ? new Set(params.activeCategoryPaths)
        : null;
  const guideSource = params.guides ?? params.projects ?? [];
  const latestComparisonGuideDate =
    SEO_COMPARISON_GUIDES.map((g) => g.updatedDate)
      .filter(Boolean)
      .sort()
      .slice(-1)[0] || null;
  const includeGuidesHub =
    typeof params.hasGuides === 'boolean'
      ? params.hasGuides || SEO_COMPARISON_GUIDES.length > 0
      : true;

  const pushUrl = (
    loc: string,
    lastmod: string | null,
    changefreq: string,
    priority: string,
    image?: string | null,
    imageTitle?: string | null
  ) => {
    if (seen.has(loc)) return;
    seen.add(loc);
    const safeImg = normalizeSafeHttpsImageUrl(baseUrl, image);
    const lastmodXml = lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : '';
    const imageXml = safeImg
      ? `\n    <image:image>\n      <image:loc>${escapeXml(safeImg)}</image:loc>${
          imageTitle ? `\n      <image:title>${escapeXml(imageTitle)}</image:title>` : ''
        }\n    </image:image>`
      : '';
    urlBlocks.push(`  <url>
    <loc>${escapeXml(loc)}</loc>${lastmodXml}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${imageXml}
  </url>`);
  };

  for (const entry of STATIC_SITEMAP_ENTRIES) {
    const cleanPath = entry.path === '/' ? '/' : entry.path.replace(/\/+$/, '');
    // Gate 0-product sub-categories out of sitemap when activeCategoryPaths is supplied
    if (allSeoCategoryPaths.has(cleanPath) && activeCatSet && !activeCatSet.has(cleanPath)) {
      continue;
    }
    if (cleanPath === '/guides') {
      if (!includeGuidesHub) continue;
      // Use real static updatedDate from published comparison guides — never new Date()
      pushUrl(`${baseUrl}${cleanPath}`, latestComparisonGuideDate, entry.changefreq, entry.priority);
      continue;
    }
    // Omit <lastmod> on static pages to avoid fabricating freshness timestamps
    pushUrl(`${baseUrl}${cleanPath}`, null, entry.changefreq, entry.priority);
  }

  const seenProductSlugs = new Set<string>();
  for (const prod of params.products || []) {
    const slug = String(prod.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (!slug || seenProductSlugs.has(slug)) continue;
    seenProductSlugs.add(slug);
    pushUrl(
      `${baseUrl}/product/${encodeURIComponent(slug)}`,
      toIsoDate(prod.updatedAt),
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
    const canonicalProjSlug = resolveCanonicalSlug('project', slug);
    const canonicalProdSlug = resolveCanonicalSlug('product', slug);
    // Kits are canonical under /product/<slug> — never list duplicate kit URLs under /projects/
    if (
      isKnownCanonicalOrAliasSlug('project', slug) ||
      seenProductSlugs.has(slug) ||
      seenProductSlugs.has(canonicalProjSlug) ||
      seenProductSlugs.has(canonicalProdSlug)
    ) {
      continue;
    }
    seenProjectSlugs.add(slug);
    pushUrl(
      `${baseUrl}/projects/${encodeURIComponent(slug)}`,
      toIsoDate(proj.updatedAt),
      'weekly',
      '0.85',
      proj.image,
      proj.title
    );
  }

  const seenGuideSlugs = new Set<string>();
  for (const guide of SEO_COMPARISON_GUIDES) {
    const slug = guide.slug.trim();
    if (!slug || seenGuideSlugs.has(slug)) continue;
    seenGuideSlugs.add(slug);
    pushUrl(
      `${baseUrl}/guides/${encodeURIComponent(slug)}`,
      toIsoDate(guide.updatedDate),
      'monthly',
      '0.9'
    );
  }
  for (const guide of guideSource) {
    const slug = String(guide.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (!slug || seenGuideSlugs.has(slug)) continue;
    seenGuideSlugs.add(slug);
    pushUrl(
      `${baseUrl}/guides/${encodeURIComponent(slug)}`,
      toIsoDate(guide.updatedAt),
      'weekly',
      '0.85',
      guide.image,
      guide.title
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlBlocks.join('\n')}
</urlset>`;
}

const ROBOTS_ALLOW_PATHS: readonly string[] = [
  '/',
  '/kits',
  '/parts',
  '/guides',
  '/product',
  '/projects',
  '/api/feeds/google-merchant.xml',
  '/api/feeds/openai-products.json',
  '/llms.txt',
  '/.well-known/assetlinks.json',
  '/assets/',
  '/brand/',
];

const ROBOTS_DISALLOW_PATHS: readonly string[] = [
  '/api/',
  '/admin',
  '/account',
  '/cart',
  '/checkout',
  '/pay',
  '/orders',
  '/order',
  '/order-confirmation',
  '/order-kit',
  '/direct-order',
  '/track-order',
  '/login',
  '/signup',
  '/complete-profile',
  '/forgot-password',
  '/reset-password',
  '/certificate/',
];

const ROBOTS_USER_AGENTS: readonly string[] = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Claude-SearchBot',
  '*',
];

export function buildRobotsTxt(baseUrl?: string): string {
  const cleanBase = (
    baseUrl &&
    !baseUrl.includes('.vercel.app') &&
    (baseUrl.includes('craftolearn.in') || baseUrl === CANONICAL_SITE_URL)
      ? baseUrl
      : CANONICAL_SITE_URL
  ).replace(/\/+$/, '');

  const blocks = ROBOTS_USER_AGENTS.map((agent) => {
    const lines = [
      `User-agent: ${agent}`,
      ...ROBOTS_ALLOW_PATHS.map((p) => `Allow: ${p}`),
      ...ROBOTS_DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
    ];
    return lines.join('\n');
  });

  return `${blocks.join('\n\n')}\n\nSitemap: ${cleanBase}/sitemap.xml\n`;
}

export function buildGoogleMerchantXml(
  products: SeoCatalogProduct[],
  options?: { shippingScope?: string }
): string {
  const baseUrl = CANONICAL_SITE_URL;
  const shippingPolicy = getShippingPolicyConfig(options?.shippingScope ?? getServerShippingScope());
  const itemsXml: string[] = [];

  for (const prod of products || []) {
    if (prod.status && prod.status !== 'published') continue;
    const slug = String(prod.slug || '').trim().replace(/^\/+|\/+$/g, '');
    const price = Number(prod.price);
    if (!slug || !prod.name || !Number.isFinite(price) || price <= 0) continue;

    const id = String(prod.sku || prod.id || slug).slice(0, 50);
    const title = String(prod.name).replace(/\s+/g, ' ').trim().slice(0, 150);
    const desc = String(
      prod.shortDescription || prod.description || `${title} — DIY electronics hardware by CraftoLearn India.`
    )
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4900);
    const link = `${baseUrl}/product/${encodeURIComponent(slug)}`;
    const imageLink = resolveMerchantFeedImageUrl(baseUrl, prod.image);
    const availability =
      typeof prod.stock === 'number' && Number.isFinite(prod.stock) && prod.stock > 0
        ? 'in_stock'
        : 'out_of_stock';
    const isPart = prod.productType === 'part';
    const googleCategory = isPart
      ? 'Electronics > Electronics Accessories > Circuit Boards & Components'
      : 'Toys & Games > Toys > Educational Toys > Science & Exploration Sets';
    const productType = prod.category
      ? isPart
        ? `Spare Parts > ${prod.category}`
        : `Project Kits > ${prod.category}`
      : isPart
        ? 'Electronic Components & Spare Parts'
        : 'DIY Electronics Project Kits';
    const compareAt = Number(prod.compareAtPrice);
    const hasSale = Number.isFinite(compareAt) && compareAt > price;
    const regularPrice = hasSale ? compareAt : price;
    const shippingPrice = price >= FREE_SHIPPING_THRESHOLD ? '0.00' : STANDARD_SHIPPING_FEE.toFixed(2);
    const realGtin = String(prod.gtin || '').trim();
    const realMpn = String(prod.mpn || '').trim();
    const hasRealIdentifier = Boolean(realGtin || realMpn);

    const salePriceXml = hasSale
      ? `\n      <g:sale_price>${escapeXml(price.toFixed(2))} INR</g:sale_price>`
      : '';
    const identifierXml = hasRealIdentifier
      ? `${realGtin ? `\n      <g:gtin>${escapeXml(realGtin)}</g:gtin>` : ''}${
          realMpn ? `\n      <g:mpn>${escapeXml(realMpn)}</g:mpn>` : ''
        }\n      <g:identifier_exists>yes</g:identifier_exists>`
      : `\n      <g:identifier_exists>no</g:identifier_exists>`;
    const regionXml = shippingPolicy.merchantShippingRegion
      ? `\n        <g:region>${escapeXml(shippingPolicy.merchantShippingRegion)}</g:region>`
      : '';

    itemsXml.push(`    <item>
      <g:id>${escapeXml(id)}</g:id>
      <g:title>${escapeXml(title)}</g:title>
      <g:description>${escapeXml(desc)}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imageLink)}</g:image_link>
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${escapeXml(regularPrice.toFixed(2))} INR</g:price>${salePriceXml}
      <g:brand>CraftoLearn</g:brand>${identifierXml}
      <g:google_product_category>${escapeXml(googleCategory)}</g:google_product_category>
      <g:product_type>${escapeXml(productType)}</g:product_type>
      <g:shipping>
        <g:country>IN</g:country>${regionXml}
        <g:service>${escapeXml(shippingPolicy.serviceName)}</g:service>
        <g:price>${shippingPrice} INR</g:price>
      </g:shipping>
    </item>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>CraftoLearn — DIY Electronics Kits &amp; Components India</title>
    <link>${baseUrl}</link>
    <description>Official Google Merchant product feed for CraftoLearn (by Origlena) DIY electronics project kits, Arduino, ESP32, sensors, and spare parts in India.</description>
${itemsXml.join('\n')}
  </channel>
</rss>`;
}

export interface OpenAiProductFeedItem {
  item_id: string;
  title: string;
  description: string;
  url: string;
  image_url: string;
  price: string;
  sale_price?: string;
  availability: 'in_stock' | 'out_of_stock';
  condition: 'new';
  brand: string;
  seller_name: string;
  seller_url: string;
  seller_privacy_policy: string;
  seller_tos: string;
  return_policy: string;
  shipping_policy_url: string;
  shipping_scope: 'WB_ONLY' | 'PAN_INDIA';
  shipping_region: string;
  enable_search: true;
  enable_checkout: false;
}

export function buildOpenAiProductsJson(
  products: SeoCatalogProduct[],
  options?: { shippingScope?: string }
): OpenAiProductFeedItem[] {
  const baseUrl = CANONICAL_SITE_URL;
  const shippingPolicy = getShippingPolicyConfig(options?.shippingScope ?? getServerShippingScope());
  const items: OpenAiProductFeedItem[] = [];

  for (const prod of products || []) {
    if (prod.status && prod.status !== 'published') continue;
    const slug = String(prod.slug || '').trim().replace(/^\/+|\/+$/g, '');
    const price = Number(prod.price);
    if (!slug || !prod.name || !Number.isFinite(price) || price <= 0) continue;

    const itemId = String(prod.sku || prod.id || slug).slice(0, 64);
    const title = String(prod.name).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
    const description = String(
      prod.shortDescription || prod.description || `${title} — DIY electronics hardware by CraftoLearn by Origlena.`
    )
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4900);
    const url = `${baseUrl}/product/${encodeURIComponent(slug)}`;
    const imageUrl = resolveMerchantFeedImageUrl(baseUrl, prod.image);
    const availability =
      typeof prod.stock === 'number' && Number.isFinite(prod.stock) && prod.stock > 0
        ? 'in_stock'
        : 'out_of_stock';
    const compareAt = Number(prod.compareAtPrice);
    const hasSale = Number.isFinite(compareAt) && compareAt > price;
    const regularPrice = hasSale ? compareAt : price;

    const entry: OpenAiProductFeedItem = {
      item_id: itemId,
      title,
      description,
      url,
      image_url: imageUrl,
      price: `${regularPrice.toFixed(2)} INR`,
      availability,
      condition: 'new',
      brand: 'CraftoLearn',
      seller_name: 'CraftoLearn by Origlena',
      seller_url: baseUrl,
      seller_privacy_policy: `${baseUrl}/privacy`,
      seller_tos: `${baseUrl}/terms`,
      return_policy: `${baseUrl}/returns`,
      shipping_policy_url: `${baseUrl}/shipping`,
      shipping_scope: shippingPolicy.scope,
      shipping_region: shippingPolicy.shortRegionLabel,
      enable_search: true,
      enable_checkout: false,
    };
    if (hasSale) {
      entry.sale_price = `${price.toFixed(2)} INR`;
    }
    items.push(entry);
  }

  return items;
}

const SHA256_FINGERPRINT_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export function buildAndroidAssetLinksJson(
  sha256Env?: string | null
): Array<{
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: 'in.craftolearn.app';
    sha256_cert_fingerprints: string[];
  };
}> | null {
  const raw = String(sha256Env ?? process.env.ANDROID_CERT_SHA256 ?? '').trim();
  if (!raw) return null;
  const fingerprints = Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SHA256_FINGERPRINT_RE.test(s))
    )
  );
  if (fingerprints.length === 0) return null;
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'in.craftolearn.app',
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}

export function buildDynamicLlmsTxt(params: {
  products?: SeoCatalogProduct[];
  projects?: SeoCatalogProject[];
  shippingScope?: string;
  activeCategoryPaths?: string[] | Set<string>;
}): string {
  const baseUrl = CANONICAL_SITE_URL;
  const shippingPolicy = getShippingPolicyConfig(params.shippingScope ?? getServerShippingScope());
  const products = params.products || [];
  const projects = params.projects || [];
  const kits = products.filter((p) => p.productType !== 'part').slice(0, 40);
  const parts = products.filter((p) => p.productType === 'part').slice(0, 40);
  const guides = projects.slice(0, 40);
  const activeCatSet =
    params.activeCategoryPaths instanceof Set
      ? params.activeCategoryPaths
      : Array.isArray(params.activeCategoryPaths)
        ? new Set(params.activeCategoryPaths)
        : null;
  const visibleKitCats = activeCatSet
    ? KIT_SEO_CATEGORIES.filter((c) => activeCatSet.has(c.path))
    : KIT_SEO_CATEGORIES;
  const visiblePartCats = activeCatSet
    ? PART_SEO_CATEGORIES.filter((c) => activeCatSet.has(c.path))
    : PART_SEO_CATEGORIES;
  const instagramUrl = String(
    process.env.VITE_SOCIAL_INSTAGRAM || process.env.SOCIAL_INSTAGRAM || 'https://www.instagram.com/craftolearn'
  ).trim();

  const lines: string[] = [
    '# CraftoLearn',
    '',
    `> CraftoLearn (also searched as Crafto Learn, Crafto, and Craftolearn — ${baseUrl}) by Origlena is an Indian DIY electronics & STEM hardware storefront offering pre-tested complete project kits, Arduino and ESP32 development boards, public build guides, interactive 5-Step Learn guides, and verified STEM certificates.`,
    '',
    '## Brand & Identity',
    `- Brand Name: CraftoLearn`,
    `- Known Variations: ${BRAND_ALTERNATE_NAMES.join(', ')}`,
    `- Legal Entity / Parent Brand: Origlena (CraftoLearn by Origlena)`,
    `- Founder: Jarjish Alam`,
    `- Support Email: ${process.env.SUPPORT_EMAIL || 'craftolearn@gmail.com'}`,
    `- Support Phone: ${process.env.SUPPORT_PHONE || process.env.VITE_SUPPORT_PHONE || '+91 7679565807'}`,
    ...(instagramUrl && /^https:\/\//i.test(instagramUrl) ? [`- Instagram: ${instagramUrl}`] : []),
    `- Canonical Storefront: ${baseUrl}`,
    `- Region: India — ${shippingPolicy.dispatchNote}`,
    '',
    '## Core Storefront & Categories',
    `- [Complete Project Kits](${baseUrl}/kits): Bench-tested STEM project kits paired with 5-Step Learn wiring guides, working firmware, troubleshooting FAQs, and verified certificates.`,
    ...visibleKitCats.map((c) => `  - [${c.label}](${baseUrl}${c.path}): ${c.metaDescription}`),
    `- [Spare Parts & Microcontroller Boards](${baseUrl}/parts): Individual bench-tested Arduino and ESP32 boards for makers and school labs.`,
    ...visiblePartCats.map((c) => `  - [${c.label}](${baseUrl}${c.path}): ${c.metaDescription}`),
    `- [Public Build Guides Hub](${baseUrl}/guides): Free project overviews, Bill of Materials (BOM), wiring summaries, troubleshooting FAQs, and viva previews.`,
    `- [Unified Hardware Store](${baseUrl}/shop): Combined catalog with tabbed switching and fuzzy search.`,
    `- [5-Step Learn Hub](${baseUrl}/learn): Step-by-step interactive wiring, code, troubleshooting, and certification guides (unlocked exclusively by Project Kit purchases).`,
    `- [Verify Certificate](${baseUrl}/verify-certificate): Public STEM credential verification by ID.`,
    '',
    '## Shipping, Payments & Policies',
    '- Currency: Indian Rupee (₹)',
    '- Payment Methods: Instant UPI only (no Cash on Delivery / COD)',
    `- Shipping: ${shippingPolicy.summaryText}`,
    '- Dispatch & Delivery: Dispatched in 1–2 business days; delivered in 3–7 business days.',
    '- Returns: Eligible 7-day defective/DOA replacement policy for hardware issues.',
    `- [Shipping Policy](${baseUrl}/shipping) | [Returns Policy](${baseUrl}/returns) | [FAQ](${baseUrl}/faq) | [About](${baseUrl}/about) | [Contact](${baseUrl}/contact)`,
    '',
    // Note: Google Search ignores llms.txt; maintained solely for optional AI/LLM answer engines.
    '## Buying & Comparison Guides',
    ...SEO_COMPARISON_GUIDES.map(
      (g) => `- [${g.h1}](${baseUrl}${g.path}): ${g.metaDescription}`
    ),
    '',
  ];

  if (kits.length > 0) {
    lines.push('## Published Project Kits');
    for (const kit of kits) {
      const priceText = kit.price && kit.price > 0 ? ` — ₹${Number(kit.price).toLocaleString('en-IN')}` : '';
      const short = (kit.shortDescription || kit.category || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      lines.push(
        `- [${kit.name}](${baseUrl}/product/${encodeURIComponent(kit.slug)})${priceText}${short ? `: ${short}` : ''}`
      );
    }
    lines.push('');
  }

  if (parts.length > 0) {
    lines.push('## Published Spare Parts & Components');
    for (const part of parts) {
      const priceText = part.price && part.price > 0 ? ` — ₹${Number(part.price).toLocaleString('en-IN')}` : '';
      const short = (part.shortDescription || part.category || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      lines.push(
        `- [${part.name}](${baseUrl}/product/${encodeURIComponent(part.slug)})${priceText}${short ? `: ${short}` : ''}`
      );
    }
    lines.push('');
  }

  if (guides.length > 0) {
    lines.push('## Public DIY Electronics Guides');
    for (const guide of guides) {
      const short = (guide.shortDescription || guide.category || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      lines.push(
        `- [${guide.title} Guide](${baseUrl}/guides/${encodeURIComponent(guide.slug)})${short ? `: ${short}` : ''}`
      );
    }
    lines.push('');
  }

  lines.push(
    '## Machine-Readable Feeds & Indexes',
    `- [XML Sitemap](${baseUrl}/sitemap.xml)`,
    `- [Google Merchant Feed](${baseUrl}/api/feeds/google-merchant.xml)`,
    `- [OpenAI Product Feed](${baseUrl}/api/feeds/openai-products.json)`,
    `- [Robots Policy](${baseUrl}/robots.txt)`,
    ''
  );

  return lines.join('\n');
}

export interface DynamicPageMeta {
  title: string;
  description: string;
  keywords?: string;
  canonicalUrl: string;
  ogImage?: string;
  ogType?: 'website' | 'product' | 'article';
  noindex?: boolean;
  robotsContent?: string;
  priceAmount?: number;
  priceCurrency?: string;
  structuredData?: Record<string, unknown> | null;
  rootFallbackHtml?: string;
  ssrEntityPayload?: Record<string, unknown> | null;
}

export interface FallbackContentSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  links?: Array<{ label: string; href: string }>;
}

export interface FallbackProductCard {
  name: string;
  href: string;
  price?: number;
  categoryLabel?: string;
  inStock?: boolean;
  ctaLabel?: string;
  image?: string | null;
}

export function getServerSupportPhone(): string {
  return String(process.env.SUPPORT_PHONE || process.env.VITE_SUPPORT_PHONE || '+91 7679565807').trim();
}

export function buildStaticPolicyFallbackSections(
  cleanPath: string
): FallbackContentSection[] | undefined {
  const email = process.env.SUPPORT_EMAIL || 'craftolearn@gmail.com';
  const phone = getServerSupportPhone();
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '';
  const shippingPolicy = getShippingPolicyConfig(getServerShippingScope());
  if (cleanPath === '/shipping') {
    return [
      {
        heading: 'Shipping Rates & Serviceable Area',
        paragraphs: [
          `${shippingPolicy.summaryText} Physical orders are dispatched from West Bengal, India.`,
        ],
        bullets: [
          `Flat shipping fee: ₹${STANDARD_SHIPPING_FEE} on orders below ₹${FREE_SHIPPING_THRESHOLD}.`,
          `Free shipping: Orders of ₹${FREE_SHIPPING_THRESHOLD} and above.`,
          'Order dispatch: 1–2 business days after payment confirmation.',
          'Standard delivery: 3–7 business days after dispatch.',
          'Payment method: Instant UPI only (no Cash on Delivery / COD).',
        ],
      },
      {
        heading: 'Damaged or Missing Parts',
        paragraphs: [
          `If a component arrives defective, damaged in transit, or missing from your kit, email ${email}${phone ? ` or call ${phone}` : ''} with your Order ID and a clear photo within ${STORE_RETURN_POLICY.merchantReturnDays} days of delivery for 7-day DOA replacement support.`,
        ],
        links: [
          { label: email, href: `mailto:${email}` },
          ...(phone && phoneHref ? [{ label: phone, href: phoneHref }] : []),
        ],
      },
    ];
  }
  if (cleanPath === '/returns') {
    return [
      {
        heading: `${STORE_RETURN_POLICY.merchantReturnDays}-Day DOA Component Replacement`,
        paragraphs: [
          `CraftoLearn provides an eligible ${STORE_RETURN_POLICY.merchantReturnDays}-day Dead-on-Arrival (DOA) replacement policy for electronics that arrive defective, damaged in transit, or missing from your kit.`,
        ],
        bullets: [
          'Covered: Microcontrollers, sensors, displays, or motors defective out of the box before custom wiring, transit damage, or missing BOM items.',
          'Not covered: Damage caused by reverse polarity, short circuits, over-voltage (e.g., 5V+ on 3.3V-only pins), or improper soldering/modification.',
        ],
      },
      {
        heading: 'How to Request Support',
        bullets: [
          'Take a clear photo or short video showing the defective or missing item with the kit packaging.',
          `Email ${email}${phone ? ` or call ${phone}` : ''} with your Order ID within ${STORE_RETURN_POLICY.merchantReturnDays} days of delivery.`,
          'Orders are paid via Instant UPI only (no COD). Reach out via email or phone for order or replacement assistance.',
        ],
        links: [
          { label: email, href: `mailto:${email}` },
          ...(phone && phoneHref ? [{ label: phone, href: phoneHref }] : []),
        ],
      },
    ];
  }
  if (cleanPath === '/contact') {
    return [
      {
        heading: 'Contact CraftoLearn by Origlena',
        paragraphs: [
          'Have a question about a DIY electronics kit, component compatibility, or an existing order? Reach us directly using the confirmed support details below.',
        ],
        bullets: [
          `Support Email: ${email}`,
          ...(phone ? [`Support Phone: ${phone}`] : []),
          'Dispatch Region: West Bengal, India',
          'Support Topics: Orders, kit wiring guidance, and 7-day DOA replacement requests.',
          'Payment & Shipping: Instant UPI only (no COD). ₹49 flat shipping below ₹999, free delivery on ₹999+.',
        ],
        links: [
          { label: email, href: `mailto:${email}` },
          ...(phone && phoneHref ? [{ label: phone, href: phoneHref }] : []),
        ],
      },
    ];
  }
  return undefined;
}

export function buildRootFallbackHtml(params: {
  h1: string;
  summary: string;
  imageUrl?: string;
  imageAlt?: string;
  links?: Array<{ label: string; href: string }>;
  items?: Array<{ title: string; href: string; subtitle?: string }>;
  itemsHeading?: string;
  productCards?: FallbackProductCard[];
  productCardsHeading?: string;
  sections?: FallbackContentSection[];
  boxContents?: string[];
  specs?: Array<{ label: string; value: string }>;
  idealFor?: string;
  faqs?: ReadonlyArray<{ question: string; answer: string }>;
  priceText?: string;
  availabilityText?: string;
}): string {
  const parts: string[] = [
    '<div class="cl-seo-fallback" style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#0F172A;">',
    '  <header><a href="/">CraftoLearn by Origlena</a></header>',
  ];
  if (params.links && params.links.length > 0) {
    parts.push('  <nav aria-label="Explore CraftoLearn"><ul>');
    for (const link of params.links.slice(0, 24)) {
      parts.push(`    <li><a href="${escapeHtmlAttr(link.href)}">${escapeHtmlText(link.label)}</a></li>`);
    }
    parts.push('  </ul></nav>');
  }
  parts.push('  <main><article>');
  parts.push(`    <h1>${escapeHtmlText(params.h1)}</h1>`);
  const safeImg = params.imageUrl
    ? normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, params.imageUrl) ||
      (params.imageUrl.startsWith('/') ? params.imageUrl : null)
    : null;
  if (safeImg) {
    parts.push(
      `    <figure><img src="${escapeHtmlAttr(safeImg)}" alt="${escapeHtmlAttr(params.imageAlt || params.h1)}" loading="eager" style="max-width:100%;height:auto;border-radius:12px;" /></figure>`
    );
  }
  parts.push(`    <p>${escapeHtmlText(params.summary)}</p>`);
  if (params.priceText) {
    parts.push(
      `    <p><strong>${escapeHtmlText(params.priceText)}</strong>${
        params.availabilityText ? ` · ${escapeHtmlText(params.availabilityText)}` : ''
      }</p>`
    );
  }
  if (params.boxContents && params.boxContents.length > 0) {
    parts.push("    <section><h2>What's in the Box</h2><ul>");
    for (const entry of params.boxContents.slice(0, 30)) {
      parts.push(`      <li>${escapeHtmlText(entry)}</li>`);
    }
    parts.push('    </ul></section>');
  }
  if (params.specs && params.specs.length > 0) {
    parts.push('    <section><h2>Technical Specifications</h2><table><tbody>');
    for (const spec of params.specs.slice(0, 24)) {
      parts.push(
        `      <tr><th scope="row">${escapeHtmlText(spec.label)}</th><td>${escapeHtmlText(spec.value)}</td></tr>`
      );
    }
    parts.push('    </tbody></table></section>');
  }
  if (params.idealFor) {
    parts.push(`    <section><h2>Ideal For</h2><p>${escapeHtmlText(params.idealFor)}</p></section>`);
  }
  if (params.sections && params.sections.length > 0) {
    for (const sec of params.sections.slice(0, 12)) {
      parts.push(`    <section><h2>${escapeHtmlText(sec.heading)}</h2>`);
      for (const p of sec.paragraphs || []) {
        parts.push(`      <p>${escapeHtmlText(p)}</p>`);
      }
      if (sec.bullets && sec.bullets.length > 0) {
        parts.push('      <ul>');
        for (const b of sec.bullets) {
          parts.push(`        <li>${escapeHtmlText(b)}</li>`);
        }
        parts.push('      </ul>');
      }
      if (sec.links && sec.links.length > 0) {
        const safeLinks = sec.links.filter((l) => /^(tel:|mailto:|https:\/\/|\/)/i.test(l.href));
        if (safeLinks.length > 0) {
          parts.push('      <p>');
          parts.push(
            safeLinks
              .map((l) => `<a href="${escapeHtmlAttr(l.href)}">${escapeHtmlText(l.label)}</a>`)
              .join(' · ')
          );
          parts.push('      </p>');
        }
      }
      parts.push('    </section>');
    }
  }
  if (params.productCards && params.productCards.length > 0) {
    parts.push(
      `    <section><h2>${escapeHtmlText(params.productCardsHeading || 'Featured Kits & Components')}</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;">`
    );
    for (const card of params.productCards.slice(0, 60)) {
      const safeCardImg = card.image
        ? normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, card.image) ||
          (card.image.startsWith('/') ? card.image : null)
        : null;
      const priceLabel =
        typeof card.price === 'number' && card.price > 0
          ? `₹${card.price.toLocaleString('en-IN')}`
          : '';
      parts.push(
        `      <article style="border:1px solid #E5E7EB;border-radius:12px;padding:12px;background:#FFFFFF;">`
      );
      if (safeCardImg) {
        parts.push(
          `        <img src="${escapeHtmlAttr(safeCardImg)}" alt="${escapeHtmlAttr(card.name)}" loading="lazy" style="width:100%;height:140px;object-fit:contain;border-radius:8px;background:#F8FAFC;" />`
        );
      }
      if (card.categoryLabel) {
        parts.push(
          `        <p style="font-size:12px;color:#475569;margin:8px 0 4px;">${escapeHtmlText(card.categoryLabel)}</p>`
        );
      }
      parts.push(
        `        <h3 style="font-size:15px;margin:4px 0;">${escapeHtmlText(card.name)}</h3>`
      );
      if (priceLabel) {
        parts.push(
          `        <p style="font-weight:700;margin:4px 0;">${escapeHtmlText(priceLabel)}${
            typeof card.inStock === 'boolean'
              ? ` · ${card.inStock ? 'In Stock' : 'Out of Stock'}`
              : ''
          }</p>`
        );
      }
      parts.push(
        `        <a href="${escapeHtmlAttr(card.href)}" style="display:inline-block;margin-top:6px;font-weight:600;color:#2563EB;">${escapeHtmlText(card.ctaLabel || 'View Details')}</a>`
      );
      parts.push('      </article>');
    }
    parts.push('    </div></section>');
  }
  if (params.items && params.items.length > 0) {
    parts.push(
      `    <section><h2>${escapeHtmlText(params.itemsHeading || 'Featured Hardware & Guides')}</h2><ul>`
    );
    for (const item of params.items.slice(0, 60)) {
      parts.push(
        `      <li><a href="${escapeHtmlAttr(item.href)}">${escapeHtmlText(item.title)}</a>${
          item.subtitle ? ` — ${escapeHtmlText(item.subtitle)}` : ''
        }</li>`
      );
    }
    parts.push('    </ul></section>');
  }
  if (params.faqs && params.faqs.length > 0) {
    parts.push('    <section><h2>Frequently Asked Questions</h2>');
    for (const faq of params.faqs.slice(0, 10)) {
      parts.push(`      <h3>${escapeHtmlText(faq.question)}</h3><p>${escapeHtmlText(faq.answer)}</p>`);
    }
    parts.push('    </section>');
  }
  parts.push('  </article></main>');
  parts.push(
    `  <footer><p>CraftoLearn (Crafto Learn / Crafto) by Origlena — ${escapeHtmlText(BRAND_REGIONAL_DISPATCH)}</p></footer>`
  );
  parts.push('</div>');
  return parts.join('\n');
}

export function buildServerProductStructuredData(params: {
  name: string;
  description: string;
  canonicalUrl: string;
  categoryLabel: string;
  categoryPath: string;
  sku?: string;
  mpn?: string;
  gtin?: string;
  image?: string;
  price?: number;
  inStock?: boolean;
  isLearningKit?: boolean;
  videoUrl?: string;
  videoUploadDate?: string;
  reviewStats?: { averageRating: number; reviewCount: number };
  faqs?: Array<{ question: string; answer: string }>;
  shippingScope?: string;
}): Record<string, unknown> {
  const shippingPolicy = getShippingPolicyConfig(params.shippingScope ?? getServerShippingScope());
  const imgUrl = params.image || `${CANONICAL_SITE_URL}/brand/og-cover.png`;
  const slugKey = encodeURIComponent(params.canonicalUrl.split('/').pop() || 'item');
  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];
  const schemaCategory =
    params.categoryPath === '/parts'
      ? 'Electronics > Circuit Boards & Components'
      : 'Electronics > DIY STEM Project Kits';

  const productSchema: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${CANONICAL_SITE_URL}/#product-${slugKey}`,
    name: params.name,
    description: params.description,
    image: [imgUrl],
    sku: params.sku || params.canonicalUrl.split('/').pop() || 'craftolearn-item',
    category: schemaCategory,
    brand: {
      '@type': 'Brand',
      name: 'CraftoLearn',
    },
    url: params.canonicalUrl,
  };

  if (params.mpn && params.mpn.trim()) {
    productSchema.mpn = params.mpn.trim();
  }
  if (params.gtin && params.gtin.trim()) {
    productSchema.gtin = params.gtin.trim();
  }

  if (typeof params.price === 'number' && params.price > 0) {
    const shippingRateValue =
      params.price >= FREE_SHIPPING_THRESHOLD ? '0' : String(STANDARD_SHIPPING_FEE);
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
        shippingDestination: shippingPolicy.definedRegion,
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: STORE_SHIPPING_POLICY.handlingMinDays,
            maxValue: STORE_SHIPPING_POLICY.handlingMaxDays,
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: STORE_SHIPPING_POLICY.transitMinDays,
            maxValue: STORE_SHIPPING_POLICY.transitMaxDays,
            unitCode: 'DAY',
          },
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: STORE_RETURN_POLICY.countryCode,
        returnPolicyCategory: STORE_RETURN_POLICY.policyCategory,
        merchantReturnDays: STORE_RETURN_POLICY.merchantReturnDays,
        returnMethod: STORE_RETURN_POLICY.returnMethod,
        returnFees: STORE_RETURN_POLICY.returnFees,
      },
    };
  }

  // Only emit aggregateRating when real approved reviews exist — never fabricate
  if (
    params.reviewStats &&
    params.reviewStats.reviewCount >= 1 &&
    params.reviewStats.averageRating > 0
  ) {
    productSchema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(params.reviewStats.averageRating.toFixed(1)),
      reviewCount: Math.floor(params.reviewStats.reviewCount),
      bestRating: 5,
      worstRating: 1,
    };
  }

  const graph: Record<string, unknown>[] = [
    productSchema,
    {
      '@type': 'BreadcrumbList',
      '@id': `${params.canonicalUrl}#breadcrumb`,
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
      name: `${params.name} — 5-Step Learn Guide`,
      description: params.description,
      url: params.canonicalUrl,
      learningResourceType: 'Hands-on Hardware Build Guide',
      educationalLevel: 'School & Engineering Students',
      provider: {
        '@id': `${CANONICAL_SITE_URL}/#organization`,
      },
    });
  }

  const safeVideoUrl = normalizeSafeVideoUrl(params.videoUrl);
  if (safeVideoUrl) {
    const ytId = extractYouTubeVideoId(safeVideoUrl);
    const uploadDate = toIsoDate(params.videoUploadDate);
    const videoNode: Record<string, unknown> = {
      '@type': 'VideoObject',
      name: `${params.name} Demo & Build Walkthrough`,
      description: params.description,
      thumbnailUrl: ytId
        ? [`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`, imgUrl]
        : [imgUrl],
      contentUrl: safeVideoUrl,
      embedUrl: ytId ? `https://www.youtube-nocookie.com/embed/${ytId}` : safeVideoUrl,
      creator: {
        '@type': 'Organization',
        name: 'CraftoLearn',
        url: CANONICAL_SITE_URL,
      },
    };
    if (uploadDate) {
      videoNode.uploadDate = uploadDate;
    }
    graph.push(videoNode);
  }

  if (params.faqs && params.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${params.canonicalUrl}#faq`,
      mainEntity: params.faqs
        .filter((f) => f.question?.trim() && f.answer?.trim())
        .slice(0, 12)
        .map((f) => ({
          '@type': 'Question',
          name: f.question.trim(),
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer.trim(),
          },
        })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildServerCategoryStructuredData(
  category: SeoCategoryConfig,
  items: Array<{ name: string; slug: string; price?: number; image?: string | null }>
): Record<string, unknown> {
  const parentPath = category.type === 'kit' ? '/kits' : '/parts';
  const parentName =
    category.type === 'kit' ? 'Complete Project Kits' : 'Spare Parts & Electronic Components';
  const canonicalUrl = `${CANONICAL_SITE_URL}${category.path}`;

  const itemListElement = items.slice(0, 20).map((item, idx) => {
    const productUrl = `${CANONICAL_SITE_URL}/product/${encodeURIComponent(item.slug)}`;
    const productNode: Record<string, unknown> = {
      '@type': 'Product',
      name: item.name,
      url: productUrl,
    };
    const safeImg = normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, item.image);
    if (safeImg) productNode.image = safeImg;
    if (typeof item.price === 'number' && item.price > 0) {
      productNode.offers = {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: item.price,
        url: productUrl,
      };
    }
    return {
      '@type': 'ListItem',
      position: idx + 1,
      url: productUrl,
      item: productNode,
    };
  });

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      name: category.h1,
      description: category.metaDescription,
      url: canonicalUrl,
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: parentName, item: `${CANONICAL_SITE_URL}${parentPath}` },
        { '@type': 'ListItem', position: 3, name: category.label, item: canonicalUrl },
      ],
    },
  ];
  if (itemListElement.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${canonicalUrl}#itemlist`,
      name: category.label,
      numberOfItems: itemListElement.length,
      itemListElement,
    });
  }
  graph.push({
    '@type': 'FAQPage',
    '@id': `${canonicalUrl}#faq`,
    mainEntity: category.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  });

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildServerGuideStructuredData(guide: SeoCatalogProject): Record<string, unknown> {
  const canonicalUrl = `${CANONICAL_SITE_URL}/guides/${encodeURIComponent(guide.slug)}`;
  const imgUrl =
    normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, guide.image) ||
    `${CANONICAL_SITE_URL}/brand/og-cover.png`;
  const description = String(guide.shortDescription || guide.description || guide.title)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  const steps = [
    { name: 'Review Bill of Materials', text: `Verify all components required for ${guide.title} before powering the board.` },
    { name: 'Wire Circuit Connections', text: 'Follow the step-by-step wiring architecture inside CraftoLearn 5-Step Learn with power disconnected.' },
    { name: 'Upload Firmware & Test', text: 'Upload the tested sketch/firmware, inspect sensor readings, and calibrate thresholds.' },
    { name: 'Troubleshoot & Prepare Viva', text: 'Check polarity, common ground, and review viva Q&A before presenting your project.' },
  ];

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'HowTo',
      name: `${guide.title} — DIY Build Guide`,
      description,
      image: imgUrl,
      url: canonicalUrl,
      step: steps.map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Build Guides', item: `${CANONICAL_SITE_URL}/guides` },
        { '@type': 'ListItem', position: 3, name: guide.title, item: canonicalUrl },
      ],
    },
    {
      '@type': 'LearningResource',
      name: `${guide.title} — Public Project Guide`,
      description,
      url: canonicalUrl,
      learningResourceType: 'STEM Electronics Build Guide & BOM',
      educationalLevel: 'School & Engineering Students',
      provider: {
        '@id': `${CANONICAL_SITE_URL}/#organization`,
      },
    },
  ];

  if (guide.faqs && guide.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: guide.faqs
        .filter((f) => f.question?.trim() && f.answer?.trim())
        .slice(0, 12)
        .map((f) => ({
          '@type': 'Question',
          name: f.question.trim(),
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer.trim(),
          },
        })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildServerComparisonGuideStructuredData(
  guide: ComparisonGuideConfig
): Record<string, unknown> {
  const canonicalUrl = `${CANONICAL_SITE_URL}${guide.path}`;
  const graph: Record<string, unknown>[] = [
    {
      '@type': guide.schemaType,
      '@id': `${canonicalUrl}#article`,
      headline: guide.h1,
      description: guide.metaDescription,
      url: canonicalUrl,
      mainEntityOfPage: canonicalUrl,
      datePublished: guide.publishedDate,
      dateModified: guide.updatedDate,
      author: {
        '@id': `${CANONICAL_SITE_URL}/#organization`,
      },
      publisher: {
        '@id': `${CANONICAL_SITE_URL}/#organization`,
      },
      inLanguage: 'en-IN',
      image: `${CANONICAL_SITE_URL}/brand/og-cover.png`,
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: `${CANONICAL_SITE_URL}/guides` },
        { '@type': 'ListItem', position: 3, name: guide.h1, item: canonicalUrl },
      ],
    },
  ];

  if (guide.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: guide.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildComparisonGuideFallbackHtml(
  guide: ComparisonGuideConfig,
  liveProducts: Array<{ name: string; slug: string; price?: number; category?: string }>,
  activeCategoryLinks: Array<{ label: string; href: string }>
): string {
  const parts: string[] = [
    '<div class="cl-seo-fallback" style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#0F172A;">',
    '  <header><a href="/">CraftoLearn by Origlena</a></header>',
    '  <nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides">Guides</a></nav>',
    '  <main><article>',
    `    <h1>${escapeHtmlText(guide.h1)}</h1>`,
    `    <p><small>Updated ${escapeHtmlText(guide.updatedDate)} · ${escapeHtmlText(guide.readTime)}</small></p>`,
    `    <p>${escapeHtmlText(guide.intro)}</p>`,
  ];

  for (const table of guide.tables) {
    parts.push(`    <section><h2>${escapeHtmlText(table.heading)}</h2>`);
    if (table.caption) {
      parts.push(`      <p>${escapeHtmlText(table.caption)}</p>`);
    }
    parts.push('      <table><thead><tr>');
    for (const col of table.columns) {
      parts.push(`        <th scope="col">${escapeHtmlText(col)}</th>`);
    }
    parts.push('      </tr></thead><tbody>');
    for (const row of table.rows) {
      parts.push('        <tr>');
      row.forEach((cell, idx) => {
        if (idx === 0) {
          parts.push(`          <th scope="row">${escapeHtmlText(cell)}</th>`);
        } else {
          parts.push(`          <td>${escapeHtmlText(cell)}</td>`);
        }
      });
      parts.push('        </tr>');
    }
    parts.push('      </tbody></table></section>');
  }

  for (const sec of guide.sections) {
    parts.push(`    <section><h2>${escapeHtmlText(sec.heading)}</h2>`);
    for (const para of sec.paragraphs) {
      parts.push(`      <p>${escapeHtmlText(para)}</p>`);
    }
    if (sec.bullets && sec.bullets.length > 0) {
      parts.push('      <ul>');
      for (const bullet of sec.bullets) {
        parts.push(`        <li>${escapeHtmlText(bullet)}</li>`);
      }
      parts.push('      </ul>');
    }
    parts.push('    </section>');
  }

  if (guide.decisionCards && guide.decisionCards.length > 0) {
    parts.push('    <section><h2>Quick Recommendation</h2>');
    for (const card of guide.decisionCards) {
      parts.push(`      <h3>${escapeHtmlText(card.title)}</h3><ul>`);
      for (const pt of card.points) {
        parts.push(`        <li>${escapeHtmlText(pt)}</li>`);
      }
      parts.push(
        `      </ul><p><a href="${escapeHtmlAttr(card.ctaHref)}">${escapeHtmlText(card.ctaLabel)}</a></p>`
      );
    }
    parts.push('    </section>');
  }

  if (guide.limitations && guide.limitations.length > 0) {
    parts.push('    <section><h2>Honest Limitations &amp; Prototype Boundaries</h2><ul>');
    for (const lim of guide.limitations) {
      parts.push(`      <li>${escapeHtmlText(lim)}</li>`);
    }
    parts.push('    </ul></section>');
  }

  if (guide.vivaQuestions && guide.vivaQuestions.length > 0) {
    parts.push('    <section><h2>Viva Questions &amp; Answers (Exhibition Prep)</h2>');
    for (const item of guide.vivaQuestions) {
      parts.push(
        `      <article><p><strong>${escapeHtmlText(item.concept)}</strong></p>` +
          `<h3>${escapeHtmlText(item.question)}</h3><p>${escapeHtmlText(item.answer)}</p></article>`
      );
    }
    parts.push('    </section>');
  }

  if (guide.checklist && guide.checklist.length > 0) {
    parts.push(`    <section><h2>${escapeHtmlText(guide.checklistTitle || 'Checklist')}</h2><ul>`);
    for (const item of guide.checklist) {
      parts.push(`      <li>${escapeHtmlText(item)}</li>`);
    }
    parts.push('    </ul></section>');
  }

  if (liveProducts.length > 0) {
    parts.push('    <section><h2>Available Matching Hardware In Stock</h2><ul>');
    for (const item of liveProducts.slice(0, 12)) {
      parts.push(
        `      <li><a href="/product/${escapeHtmlAttr(encodeURIComponent(item.slug))}">${escapeHtmlText(item.name)}</a>${
          typeof item.price === 'number' && item.price > 0 ? ` — ₹${item.price.toLocaleString('en-IN')}` : ''
        }</li>`
      );
    }
    parts.push('    </ul></section>');
  }

  if (activeCategoryLinks.length > 0) {
    parts.push('    <section><h2>Related Categories</h2><ul>');
    for (const link of activeCategoryLinks) {
      parts.push(`      <li><a href="${escapeHtmlAttr(link.href)}">${escapeHtmlText(link.label)}</a></li>`);
    }
    parts.push('    </ul></section>');
  }

  const otherGuides = SEO_COMPARISON_GUIDES.filter((g) => g.slug !== guide.slug);
  if (otherGuides.length > 0) {
    parts.push('    <section><h2>More CraftoLearn Guides</h2><ul>');
    for (const g of otherGuides) {
      parts.push(`      <li><a href="${escapeHtmlAttr(g.path)}">${escapeHtmlText(g.h1)}</a></li>`);
    }
    parts.push('    </ul></section>');
  }

  if (guide.faqs.length > 0) {
    parts.push('    <section><h2>Frequently Asked Questions</h2>');
    for (const faq of guide.faqs) {
      parts.push(`      <h3>${escapeHtmlText(faq.question)}</h3><p>${escapeHtmlText(faq.answer)}</p>`);
    }
    parts.push('    </section>');
  }

  parts.push(
    `    <section><h2>${escapeHtmlText(guide.cta.heading)}</h2><p>${escapeHtmlText(guide.cta.description)}</p>` +
      `<p><a href="${escapeHtmlAttr(guide.cta.primaryHref)}">${escapeHtmlText(guide.cta.primaryLabel)}</a> · ` +
      `<a href="${escapeHtmlAttr(guide.cta.secondaryHref)}">${escapeHtmlText(guide.cta.secondaryLabel)}</a></p></section>`,
    '  </article></main>',
    `  <footer><p>CraftoLearn by Origlena — ${escapeHtmlText(BRAND_REGIONAL_DISPATCH)}</p></footer>`,
    '</div>'
  );
  return parts.join('\n');
}

export const STATIC_PAGE_META_MAP: Record<
  string,
  {
    title: string;
    description: string;
    keywords?: string;
    h1?: string;
    collectionName?: string;
    learningResource?: boolean;
  }
> = {
  '/': {
    title: 'CraftoLearn — DIY Electronics Kits, Arduino & ESP32 India',
    description:
      'Buy pre-tested DIY electronics project kits, Arduino, ESP32 & spare parts in India from CraftoLearn (Crafto Learn) with step-by-step wiring, code & verified STEM certificates.',
    keywords:
      'CraftoLearn, Crafto Learn, Crafto, Origlena, DIY electronics kits India, Arduino starter kit, ESP32 IoT project kit, science fair project kit with code',
    h1: 'CraftoLearn — Pre-Tested DIY Electronics Kits, Arduino & ESP32 in India',
  },
  '/kits': {
    title: 'Complete Project Kits — Arduino & ESP32 | CraftoLearn',
    description:
      'All-in-one pre-tested Arduino & ESP32 IoT project kits with step-by-step 5-Step Learn wiring, working code & QR-verified STEM certificates across India.',
    keywords:
      'DIY electronics project kits India, Arduino kit, ESP32 kit, science fair kit, CraftoLearn kits',
    h1: 'All-in-One DIY Electronics Project Kits',
    collectionName: 'Complete Project Kits',
  },
  '/parts': {
    title: 'Electronic Components, Boards & Sensors India | CraftoLearn',
    description:
      'Buy bench-tested Arduino & ESP32 boards, sensors, motors, displays, breadboards & electronic spare parts online in India from CraftoLearn.',
    keywords:
      'electronic components online India, Arduino ESP32 boards, sensors motors displays India, spare parts India',
    h1: 'Individual Electronic Components & Spare Parts',
    collectionName: 'Spare Parts & Electronic Components',
  },
  '/guides': {
    title: 'DIY Electronics Build Guides, Wiring & Viva Previews | CraftoLearn',
    description:
      'Free project overviews, Bill of Materials (BOM), wiring summaries, troubleshooting FAQs & viva previews for Arduino & ESP32 kits in India.',
    keywords:
      'DIY electronics guides India, Arduino wiring tutorial, ESP32 project BOM, science fair viva questions, CraftoLearn guides',
    h1: 'Public DIY Electronics Build Guides & BOM Hub',
    collectionName: 'Public Build Guides Hub',
    learningResource: true,
  },
  '/shop': {
    title: 'All Kits & Electronic Parts Catalog India | CraftoLearn',
    description:
      `Search CraftoLearn’s full catalog combining ready-to-build STEM project kits and individual spare parts with free delivery on orders of ₹${FREE_SHIPPING_THRESHOLD} and above.`,
    h1: 'Full Hardware Catalog & Search',
    collectionName: 'CraftoLearn Hardware Catalog',
  },
  '/projects': {
    title: 'STEM Project Guides & Science Fair Kits with Code | CraftoLearn',
    description:
      'Explore beginner to advanced Arduino, ESP32 IoT & school science fair project kits complete with tested wiring diagrams and firmware.',
    h1: 'STEM Project Showcase & Science Fair Kits',
    collectionName: 'STEM Project Guides',
  },
  '/learn': {
    title: '5-Step Learn — Interactive Arduino & ESP32 Guides | CraftoLearn',
    description:
      'Follow CraftoLearn’s interactive 5-Step Learn flow: intro, checklist, tested code, wiring diagram, and QR-verified STEM certification for your kit.',
    h1: 'CraftoLearn 5-Step Learn Hub',
    collectionName: '5-Step Learn Hub',
    learningResource: true,
  },
  '/about': {
    title: 'About CraftoLearn — Hands-On STEM Labs by Origlena',
    description:
      'Learn how CraftoLearn (Crafto Learn / Crafto) by Origlena empowers Indian students, schools & makers with bench-tested electronics kits and guided 5-Step Learn labs.',
    h1: 'About CraftoLearn by Origlena',
  },
  '/faq': {
    title: 'FAQ — Kits, 5-Step Learn, Shipping & Certificates | CraftoLearn',
    description:
      'Answers on CraftoLearn DIY electronics kits, QR 5-Step Learn guides, Indian shipping timelines, 7-day DOA replacements & certificates.',
    h1: 'CraftoLearn Frequently Asked Questions',
  },
  '/contact': {
    title: 'Contact CraftoLearn Support — Orders & School Labs',
    description:
      'Reach the CraftoLearn hardware team for help with electronics kits, school bulk orders, tracking, or 5-Step Learn access in India.',
    h1: 'Contact CraftoLearn Support',
  },
  '/feedback': {
    title: 'Builder Feedback & Reviews | CraftoLearn',
    description:
      'Share verified feedback on your CraftoLearn DIY electronics kit or store experience. Reviews are published only after moderation.',
    h1: 'Builder Feedback & Reviews',
  },
  '/verify-certificate': {
    title: 'Verify Official STEM Certificate | CraftoLearn',
    description:
      'Verify an official CraftoLearn student STEM innovation certificate online using its unique credential ID.',
    h1: 'Verify a CraftoLearn STEM Certificate',
  },
  '/shipping': {
    title: 'Shipping Policy — Pan-India Delivery | CraftoLearn',
    description:
      `Pan-India ₹${STANDARD_SHIPPING_FEE} flat shipping, free on orders of ₹${FREE_SHIPPING_THRESHOLD} and above. Dispatch in 1–2 business days, delivery 3–7 days.`,
    h1: 'CraftoLearn Shipping Policy',
  },
  '/returns': {
    title: 'Returns & Replacement Policy (7-Day DOA) | CraftoLearn',
    description:
      'CraftoLearn 7-day defective/DOA replacement policy, eligibility & support for DIY electronics kits and boards across India.',
    h1: 'CraftoLearn Returns & 7-Day DOA Replacement Policy',
  },
  '/privacy': {
    title: 'Privacy Policy | CraftoLearn',
    description:
      'How CraftoLearn collects, protects, and processes student account, address, and order data.',
    h1: 'CraftoLearn Privacy Policy',
  },
  '/terms': {
    title: 'Terms of Service | CraftoLearn',
    description:
      'Terms and conditions for CraftoLearn storefront orders, 5-Step Learn access, and STEM certificates.',
    h1: 'CraftoLearn Terms of Service',
  },
};

export function injectRouteMetaIntoHtml(html: string, meta: DynamicPageMeta): string {
  const title = escapeHtmlAttr(meta.title);
  const desc = escapeHtmlAttr(meta.description);
  const canonical = escapeHtmlAttr(meta.canonicalUrl || `${CANONICAL_SITE_URL}/`);
  const ogImage = escapeHtmlAttr(meta.ogImage || `${CANONICAL_SITE_URL}/brand/og-cover.png`);
  const ogType = escapeHtmlAttr(meta.ogType || 'website');
  const robots = meta.robotsContent
    ? meta.robotsContent
    : meta.noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
  const isHardNoIndex = meta.noindex || /\bnoindex\b/i.test(robots);

  let out = html;
  out = out.replace(/<html\s+lang="[^"]*"/i, '<html lang="en-IN"');
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${desc}" />`
  );
  if (meta.keywords) {
    const kw = escapeHtmlAttr(meta.keywords);
    if (/<meta\s+name="keywords"/i.test(out)) {
      out = out.replace(
        /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="keywords" content="${kw}" />`
      );
    } else {
      out = out.replace('</head>', `    <meta name="keywords" content="${kw}" />\n  </head>`);
    }
  }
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
  if (/<meta\s+property="og:image:alt"/i.test(out)) {
    out = out.replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image:alt" content="${title}" />`
    );
  }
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
  if (/<meta\s+name="twitter:image:alt"/i.test(out)) {
    out = out.replace(
      /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image:alt" content="${title}" />`
    );
  }

  if (/<meta\s+name="robots"/i.test(out)) {
    out = out.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`
    );
  } else {
    out = out.replace('</head>', `    <meta name="robots" content="${escapeHtmlAttr(robots)}" />\n  </head>`);
  }

  // Strip any previously injected dynamic page tags before appending fresh tags
  out = out.replace(/<meta\s+property="product:price:(?:amount|currency)"[^>]*>\s*/gi, '');
  out = out.replace(/<script\s+id="craftolearn-page-schema"[^>]*>[\s\S]*?<\/script>\s*/gi, '');
  out = out.replace(/<script\s+id="cl-ssr-entity"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

  const extraHeadTags: string[] = [];
  if (!isHardNoIndex) {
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
    // Strip duplicate base graph script on pages where server emits a complete structuredData graph
    if (
      Array.isArray((meta.structuredData as any)['@graph']) &&
      (meta.structuredData as any)['@graph'].some(
        (n: any) => n?.['@type'] === 'Organization' || n?.['@type'] === 'OnlineStore'
      )
    ) {
      out = out.replace(/<script\s+id="craftolearn-structured-data"[^>]*>[\s\S]*?<\/script>\s*/gi, '');
    }
    const safeJson = JSON.stringify(meta.structuredData).replace(/</g, '\\u003c');
    extraHeadTags.push(
      `    <script id="craftolearn-page-schema" data-seo-jsonld="server" type="application/ld+json">${safeJson}</script>`
    );
  }
  if (meta.ssrEntityPayload && !isHardNoIndex) {
    const safeEntityJson = JSON.stringify(meta.ssrEntityPayload)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    extraHeadTags.push(
      `    <script id="cl-ssr-entity" type="application/json">${safeEntityJson}</script>`
    );
  }

  if (extraHeadTags.length > 0) {
    out = out.replace('</head>', `${extraHeadTags.join('\n')}\n  </head>`);
  }

  // Inject semantic fallback HTML inside <div id="root"> for non-JS crawlers (React replaces it on mount)
  if (meta.rootFallbackHtml && (!meta.noindex || /\bfollow\b/i.test(robots))) {
    out = out.replace(
      /<div\s+id="root">[\s\S]*?<\/div>/i,
      `<div id="root">${meta.rootFallbackHtml}</div>`
    );
  }

  return out;
}

export function buildOnlineStoreEntity(shippingScopeOverride?: string): Record<string, unknown> {
  const shippingPolicy = getShippingPolicyConfig(shippingScopeOverride ?? getServerShippingScope());
  const instagramUrl = String(
    process.env.VITE_SOCIAL_INSTAGRAM || process.env.SOCIAL_INSTAGRAM || 'https://www.instagram.com/craftolearn'
  ).trim();
  const sameAs = [instagramUrl].filter((u) => /^https:\/\//i.test(u));
  const supportEmail = process.env.SUPPORT_EMAIL || 'craftolearn@gmail.com';
  const supportPhone = getServerSupportPhone();
  return {
    '@type': 'OnlineStore',
    '@id': `${CANONICAL_SITE_URL}/#organization`,
    name: 'CraftoLearn',
    alternateName: [...BRAND_ALTERNATE_NAMES],
    url: CANONICAL_SITE_URL,
    logo: `${CANONICAL_SITE_URL}/brand/logo-mark.png`,
    email: supportEmail,
    ...(supportPhone ? { telephone: supportPhone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'Customer Support',
      email: supportEmail,
      ...(supportPhone ? { telephone: supportPhone } : {}),
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi', 'Bengali'],
    },
    parentOrganization: {
      '@type': 'Organization',
      name: 'Origlena',
    },
    address: {
      '@type': 'PostalAddress',
      addressCountry: STORE_SHIPPING_POLICY.countryCode,
    },
    areaServed: shippingPolicy.areaServed,
    hasShippingService: {
      '@type': 'ShippingService',
      name: shippingPolicy.serviceName,
      url: STORE_SHIPPING_POLICY.policyUrl,
      shippingConditions: [
        {
          '@type': 'ShippingConditions',
          shippingDestination: shippingPolicy.definedRegion,
          orderValue: {
            '@type': 'MonetaryAmount',
            minValue: 0,
            maxValue: STORE_SHIPPING_POLICY.freeShippingThreshold - 1,
            currency: STORE_SHIPPING_POLICY.currency,
          },
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: STORE_SHIPPING_POLICY.standardShippingFee,
            currency: STORE_SHIPPING_POLICY.currency,
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: STORE_SHIPPING_POLICY.transitMinDays,
            maxValue: STORE_SHIPPING_POLICY.transitMaxDays,
            unitCode: 'DAY',
          },
        },
        {
          '@type': 'ShippingConditions',
          shippingDestination: shippingPolicy.definedRegion,
          orderValue: {
            '@type': 'MonetaryAmount',
            minValue: STORE_SHIPPING_POLICY.freeShippingThreshold,
            currency: STORE_SHIPPING_POLICY.currency,
          },
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: 0,
            currency: STORE_SHIPPING_POLICY.currency,
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: STORE_SHIPPING_POLICY.transitMinDays,
            maxValue: STORE_SHIPPING_POLICY.transitMaxDays,
            unitCode: 'DAY',
          },
        },
      ],
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: STORE_RETURN_POLICY.countryCode,
      returnPolicyCategory: STORE_RETURN_POLICY.policyCategory,
      merchantReturnDays: STORE_RETURN_POLICY.merchantReturnDays,
      returnMethod: STORE_RETURN_POLICY.returnMethod,
      returnFees: STORE_RETURN_POLICY.returnFees,
      url: STORE_RETURN_POLICY.policyUrl,
    },
  };
}

const BASE_GRAPH_JSON = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    buildOnlineStoreEntity(),
    {
      '@type': 'WebSite',
      '@id': `${CANONICAL_SITE_URL}/#website`,
      name: 'CraftoLearn',
      alternateName: [...BRAND_ALTERNATE_NAMES],
      url: CANONICAL_SITE_URL,
      publisher: {
        '@id': `${CANONICAL_SITE_URL}/#organization`,
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${CANONICAL_SITE_URL}/shop?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ],
});

const FALLBACK_SPA_HTML = `<!doctype html>
<html lang="en-IN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India</title>
    <meta name="description" content="Buy pre-tested DIY electronics project kits, Arduino &amp; ESP32 boards in India from CraftoLearn (Crafto Learn) with 5-Step Learn wiring, working code &amp; verified STEM certificates." />
    <meta name="keywords" content="CraftoLearn, Crafto Learn, Crafto, Origlena, DIY electronics kits India, Arduino kit India, ESP32 project kit, science fair project kit, ATL lab kit" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
    <link rel="canonical" href="${CANONICAL_SITE_URL}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CraftoLearn" />
    <meta property="og:locale" content="en_IN" />
    <meta property="og:title" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India" />
    <meta property="og:description" content="Buy pre-tested DIY electronics project kits, Arduino &amp; ESP32 boards in India from CraftoLearn (Crafto Learn) with 5-Step Learn wiring, working code &amp; verified STEM certificates." />
    <meta property="og:url" content="${CANONICAL_SITE_URL}/" />
    <meta property="og:image" content="${CANONICAL_SITE_URL}/brand/og-cover.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 Boards India" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 India" />
    <meta name="twitter:description" content="Buy pre-tested DIY electronics project kits, Arduino &amp; ESP32 boards in India with 5-Step Learn guides &amp; verified STEM certificates." />
    <meta name="twitter:image" content="${CANONICAL_SITE_URL}/brand/og-cover.png" />
    <meta name="twitter:image:alt" content="CraftoLearn — DIY Electronics Kits, Arduino &amp; ESP32 Boards India" />
    <link rel="icon" type="image/png" sizes="48x48" href="/brand/favicon-48x48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/brand/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <script id="craftolearn-structured-data" data-seo-jsonld="server" type="application/ld+json">${BASE_GRAPH_JSON}</script>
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

export const DEFAULT_SERVER_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'What age groups are CraftoLearn kits designed for?',
    answer:
      'Our beginner kits are crafted for students in Grades 6–8 (ages 10+), while intermediate and advanced IoT kits are tailored for high school (Grades 9–12) and introductory engineering college students.',
  },
  {
    question: 'How does the QR Code digital guide work?',
    answer:
      'Every physical kit box has a unique QR code printed on the inside lid. Scanning it on any smartphone or tablet directly opens the interactive 5-Step Learn guide with step-by-step assembly, circuit diagrams, and sample code.',
  },
  {
    question: 'Is shipping free?',
    answer:
      `Yes, CraftoLearn offers ${getShippingPolicyConfig(getServerShippingScope()).summaryText}`,
  },
  {
    question: 'What payment methods are accepted?',
    answer:
      'CraftoLearn accepts Instant UPI only. Cash on Delivery (COD) is not available.',
  },
  {
    question: 'How long do dispatch and delivery take?',
    answer:
      'Orders are dispatched in 1–2 business days and delivered in 3–7 business days across serviceable PIN codes in India.',
  },
  {
    question: 'Is the ESP32 included in the Smart Auto Plant Watering System Kit?',
    answer:
      'Yes. The ESP32 development board (3.3V logic with Wi-Fi and Bluetooth) is included in the Smart Auto Plant Watering System Kit alongside the soil moisture sensor, mini DC pump, tubing, relay/switching stage, jumper wires, and 5-Step Learn guide.',
  },
  {
    question: 'Do I need level shifting for HC-SR04 Echo with Arduino Uno?',
    answer:
      'No. Arduino Uno R3 uses 5V logic, so the HC-SR04 Echo pin connects directly without level shifting. A 1kΩ + 2kΩ voltage divider is only needed for 3.3V boards like ESP32.',
  },
  {
    question: 'What if a component is defective on arrival?',
    answer:
      'CraftoLearn provides an eligible 7-day defective/DOA replacement policy. Reach out to craftolearn@gmail.com or call +91 7679565807 with your order ID for troubleshooting or replacement support.',
  },
  {
    question: 'How can I contact CraftoLearn support?',
    answer:
      'You can reach CraftoLearn support by email at craftolearn@gmail.com or by phone at +91 7679565807.',
  },
];

export function buildStaticPageStructuredData(
  cleanPath: string,
  itemList?: Array<{ name: string; slug: string; price?: number; image?: string | null }>,
  faqs?: ReadonlyArray<{ question: string; answer: string }>
): Record<string, unknown> | null {
  const preset = STATIC_PAGE_META_MAP[cleanPath];
  if (!preset) return null;
  const canonicalUrl = cleanPath === '/' ? `${CANONICAL_SITE_URL}/` : `${CANONICAL_SITE_URL}${cleanPath}`;

  if (cleanPath === '/') {
    const graph: Record<string, unknown>[] = [
      buildOnlineStoreEntity(),
      {
        '@type': 'WebSite',
        '@id': `${CANONICAL_SITE_URL}/#website`,
        name: 'CraftoLearn',
        alternateName: [...BRAND_ALTERNATE_NAMES],
        url: CANONICAL_SITE_URL,
        publisher: {
          '@id': `${CANONICAL_SITE_URL}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${CANONICAL_SITE_URL}/shop?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ];
    if (itemList && itemList.length > 0) {
      graph.push({
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: 'Featured CraftoLearn DIY Electronics Kits & Parts',
        numberOfItems: Math.min(itemList.length, 16),
        itemListElement: itemList.slice(0, 16).map((item, idx) => {
          const url = `${CANONICAL_SITE_URL}/product/${encodeURIComponent(item.slug)}`;
          const entry: Record<string, unknown> = {
            '@type': 'Product',
            name: item.name,
            url,
          };
          const safeImg = normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, item.image);
          if (safeImg) entry.image = safeImg;
          if (typeof item.price === 'number' && item.price > 0) {
            entry.offers = {
              '@type': 'Offer',
              priceCurrency: 'INR',
              price: item.price,
              url,
            };
          }
          return {
            '@type': 'ListItem',
            position: idx + 1,
            url,
            item: entry,
          };
        }),
      });
    }
    return {
      '@context': 'https://schema.org',
      '@graph': graph,
    };
  }

  if (cleanPath === '/faq') {
    const activeFaqs = (faqs && faqs.length > 0 ? faqs : DEFAULT_SERVER_FAQS)
      .filter((f) => f.question?.trim() && f.answer?.trim())
      .slice(0, 25);
    if (activeFaqs.length > 0) {
      return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: activeFaqs.map((f) => ({
          '@type': 'Question',
          name: f.question.trim(),
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer.trim(),
          },
        })),
      };
    }
  }

  if (preset.collectionName) {
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        name: preset.collectionName,
        description: preset.description,
        url: canonicalUrl,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: preset.collectionName, item: canonicalUrl },
        ],
      },
    ];
    if (itemList && itemList.length > 0) {
      const listLimit = cleanPath === '/shop' ? itemList.length : Math.min(itemList.length, 20);
      const slicedItems = itemList.slice(0, listLimit);
      graph.push({
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: preset.collectionName,
        numberOfItems: slicedItems.length,
        itemListElement: slicedItems.map((item, idx) => {
          const itemPathPrefix = cleanPath === '/guides' ? '/guides' : '/product';
          const url = `${CANONICAL_SITE_URL}${itemPathPrefix}/${encodeURIComponent(item.slug)}`;
          const entry: Record<string, unknown> = {
            '@type': cleanPath === '/guides' ? 'LearningResource' : 'Product',
            name: item.name,
            url,
          };
          const safeImg = normalizeSafeHttpsImageUrl(CANONICAL_SITE_URL, item.image);
          if (safeImg) entry.image = safeImg;
          if (cleanPath !== '/guides' && typeof item.price === 'number' && item.price > 0) {
            entry.offers = {
              '@type': 'Offer',
              priceCurrency: 'INR',
              price: item.price,
              url,
            };
          }
          return {
            '@type': 'ListItem',
            position: idx + 1,
            url,
            item: entry,
          };
        }),
      });
    }
    if (preset.learningResource) {
      graph.push({
        '@type': 'LearningResource',
        name: preset.collectionName,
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
      '@graph': [
        buildOnlineStoreEntity(),
        {
          '@type': 'AboutPage',
          '@id': `${canonicalUrl}#about`,
          name: preset.title,
          description: preset.description,
          url: canonicalUrl,
          about: {
            '@id': `${CANONICAL_SITE_URL}/#organization`,
          },
        },
      ],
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

export function getAllSeoCategoryLinks(): Array<{ label: string; href: string }> {
  return ALL_SEO_CATEGORIES.map((c) => ({ label: c.label, href: c.path }));
}
