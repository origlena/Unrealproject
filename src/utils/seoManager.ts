import { BRAND, CANONICAL_SITE_URL, getCanonicalSiteUrl, getPublicSocialLinks } from '../config/brand';
import {
  ALL_SEO_CATEGORIES,
  BRAND_ALTERNATE_NAMES,
  getSeoCategoryByPath,
} from '../config/seoCategories';
import type { ComparisonGuideConfig } from '../config/seoComparisonGuides';
import { extractYouTubeVideoId } from '../config/seoGuideLinks';
import {
  FREE_SHIPPING_THRESHOLD,
  getShippingPolicyConfig,
  STANDARD_SHIPPING_FEE,
  STORE_RETURN_POLICY,
  STORE_SHIPPING_POLICY,
} from './shipping';

export { CANONICAL_SITE_URL };

export interface SeoSettings {
  siteTitle: string;
  metaDescription: string;
  keywords: string[];
  ogImage: string;
  googleSearchConsoleVerification: string;
  bingVerification: string;
  robotsDirective: string;
  enableStructuredData: boolean;
  customHeaderScripts: string;
}

export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  siteTitle: 'CraftoLearn — DIY Electronics Kits, Arduino & ESP32 India',
  metaDescription:
    'Buy pre-tested DIY electronics project kits, Arduino & ESP32 boards in India from CraftoLearn (Crafto Learn) with 5-Step Learn wiring, working code & verified STEM certificates.',
  keywords: [
    'CraftoLearn',
    'Crafto Learn',
    'Crafto',
    'Origlena',
    'DIY electronics kits India',
    'Arduino kit India',
    'ESP32 project kit',
    'science fair project kit',
    'ATL lab kit',
    'Arduino Uno R3',
    'Arduino Mega 2560',
    'verified STEM certificates',
  ],
  ogImage: `${CANONICAL_SITE_URL}/brand/og-cover.png`,
  googleSearchConsoleVerification: '',
  bingVerification: '',
  robotsDirective: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
  enableStructuredData: true,
  customHeaderScripts: '',
};

const SEO_STORAGE_KEY = 'craftolearn_admin_seo_settings_v1';

export function getCanonicalBaseUrl(): string {
  return getCanonicalSiteUrl();
}

function normalizePath(raw: string): string {
  const withoutQuery = (raw || '/').split('?')[0].split('#')[0];
  return withoutQuery.replace(/\/+$/, '') || '/';
}

export function isNoIndexRoute(pathname: string): boolean {
  const p = normalizePath(pathname);
  return (
    p === '/admin' ||
    p.startsWith('/admin/') ||
    p === '/account' ||
    p.startsWith('/account/') ||
    p === '/cart' ||
    p === '/checkout' ||
    p.startsWith('/pay/') ||
    p.startsWith('/orders/') ||
    p.startsWith('/order/') ||
    p.startsWith('/order-details/') ||
    p.startsWith('/order-confirmation/') ||
    p.startsWith('/order-confirmed/') ||
    p.startsWith('/order-kit/') ||
    p.startsWith('/direct-order/') ||
    p.startsWith('/track-order/') ||
    p.startsWith('/checkout/success/') ||
    p === '/login' ||
    p === '/signup' ||
    p === '/complete-profile' ||
    p === '/forgot-password' ||
    p === '/reset-password' ||
    p.startsWith('/certificate/') ||
    p.startsWith('/verify-certificate/') ||
    p.startsWith('/verify/')
  );
}

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(selector: string) {
  const el = document.querySelector(selector);
  if (el) el.remove();
}

function upsertLink(selector: string, attrs: Record<string, string>, href: string) {
  let link = document.querySelector(selector);
  if (!link) {
    link = document.createElement('link');
    Object.entries(attrs).forEach(([k, v]) => link!.setAttribute(k, v));
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function removeServerInjectedJsonLdExcept(keepId?: string) {
  document.querySelectorAll('script[data-seo-jsonld="server"]').forEach((node) => {
    if (!keepId || node.id !== keepId) {
      node.remove();
    }
  });
}

function setJsonLdScript(id: string, payload: Record<string, unknown> | null) {
  const existing = document.querySelector(`#${id}`);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  removeServerInjectedJsonLdExcept(id);
  let script = existing;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.setAttribute('type', 'application/ld+json');
    document.head.appendChild(script);
  }
  script.setAttribute('data-seo-jsonld', 'client');
  script.textContent = JSON.stringify(payload);
}

function buildBaseGraph(): Record<string, unknown> {
  const baseUrl = getCanonicalBaseUrl();
  const shippingPolicy = getShippingPolicyConfig(BRAND.shippingScope);
  const org: Record<string, unknown> = {
    '@type': 'OnlineStore',
    '@id': `${baseUrl}/#organization`,
    name: BRAND.name || 'CraftoLearn',
    alternateName: [...BRAND_ALTERNATE_NAMES],
    url: baseUrl,
    logo: `${baseUrl}/brand/logo-mark.png`,
    email: BRAND.supportEmail || 'craftolearn@gmail.com',
    ...(getPublicSocialLinks().length > 0
      ? { sameAs: getPublicSocialLinks().map((s) => s.url) }
      : {}),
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
  if (BRAND.legalName && !BRAND.isPlaceholderContact(BRAND.legalName)) {
    org.legalName = BRAND.legalName;
  }
  const contactPoint: Record<string, unknown> = {
    '@type': 'ContactPoint',
    contactType: 'Customer Support',
    areaServed: 'IN',
    availableLanguage: ['English', 'Hindi', 'Bengali'],
  };
  if (BRAND.supportPhone && !BRAND.isPlaceholderContact(BRAND.supportPhone)) {
    contactPoint.telephone = BRAND.supportPhone;
  }
  if (BRAND.supportEmail && !BRAND.isPlaceholderContact(BRAND.supportEmail)) {
    contactPoint.email = BRAND.supportEmail;
  }
  org.contactPoint = contactPoint;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      org,
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        name: BRAND.name || 'CraftoLearn',
        alternateName: [...BRAND_ALTERNATE_NAMES],
        url: baseUrl,
        publisher: {
          '@id': `${baseUrl}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${baseUrl}/shop?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function getSeoSettings(): SeoSettings {
  try {
    const stored = localStorage.getItem(SEO_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        ...DEFAULT_SEO_SETTINGS,
        ...parsed,
        ogImage: parsed?.ogImage || DEFAULT_SEO_SETTINGS.ogImage,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_SEO_SETTINGS;
}

export function saveSeoSettings(settings: SeoSettings): void {
  try {
    localStorage.setItem(SEO_STORAGE_KEY, JSON.stringify(settings));
    applySeoSettings(settings);
  } catch {
    // Ignore storage write errors
  }
}

export function applySeoSettings(
  settings?: SeoSettings,
  pageTitle?: string,
  pageDescription?: string,
  pageKeywords?: string[],
  options?: {
    canonicalPath?: string;
    ogImage?: string;
    ogType?: 'website' | 'product' | 'article';
    noindex?: boolean;
    robotsDirective?: string;
    priceAmount?: number;
    priceCurrency?: string;
  }
) {
  if (typeof document === 'undefined') return;
  const seo = settings || getSeoSettings();
  const baseUrl = getCanonicalBaseUrl();
  const title = pageTitle || seo.siteTitle;
  const description = (pageDescription || seo.metaDescription).slice(0, 160);
  const keywordsList = pageKeywords && pageKeywords.length > 0 ? pageKeywords : seo.keywords;
  const canonicalPath = normalizePath(
    options?.canonicalPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/')
  );
  const canonicalUrl = canonicalPath === '/' ? `${baseUrl}/` : `${baseUrl}${canonicalPath}`;
  const rawOg = options?.ogImage || seo.ogImage || DEFAULT_SEO_SETTINGS.ogImage;
  const ogImage = /^https?:\/\//i.test(rawOg)
    ? rawOg
    : `${baseUrl}${rawOg.startsWith('/') ? rawOg : `/${rawOg}`}`;
  const robotsValue = options?.robotsDirective
    ? options.robotsDirective
    : (options?.noindex ?? isNoIndexRoute(canonicalPath))
      ? 'noindex, nofollow'
      : seo.robotsDirective || DEFAULT_SEO_SETTINGS.robotsDirective;
  const noindex = /\bnoindex\b/i.test(robotsValue);

  document.documentElement.setAttribute('lang', 'en-IN');
  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description' }, description);
  upsertMeta('meta[name="keywords"]', { name: 'keywords' }, keywordsList.join(', '));
  upsertMeta('meta[name="robots"]', { name: 'robots' }, robotsValue);
  upsertLink('link[rel="canonical"]', { rel: 'canonical' }, canonicalUrl);

  if (!noindex) {
    upsertLink(
      'link[rel="alternate"][hreflang="en-in"]',
      { rel: 'alternate', hreflang: 'en-in' },
      canonicalUrl
    );
    upsertLink(
      'link[rel="alternate"][hreflang="x-default"]',
      { rel: 'alternate', hreflang: 'x-default' },
      canonicalUrl
    );
  } else {
    document.querySelector('link[rel="alternate"][hreflang="en-in"]')?.remove();
    document.querySelector('link[rel="alternate"][hreflang="x-default"]')?.remove();
  }

  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, BRAND.name || 'CraftoLearn');
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale' }, 'en_IN');
  upsertMeta('meta[property="og:type"]', { property: 'og:type' }, options?.ogType || 'website');
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description);
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, ogImage);
  upsertMeta('meta[property="og:image:alt"]', { property: 'og:image:alt' }, title);

  if (options?.ogType === 'product' && typeof options.priceAmount === 'number' && options.priceAmount > 0) {
    upsertMeta(
      'meta[property="product:price:amount"]',
      { property: 'product:price:amount' },
      String(options.priceAmount)
    );
    upsertMeta(
      'meta[property="product:price:currency"]',
      { property: 'product:price:currency' },
      options.priceCurrency || 'INR'
    );
  } else {
    removeMeta('meta[property="product:price:amount"]');
    removeMeta('meta[property="product:price:currency"]');
  }

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image');
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, ogImage);
  upsertMeta('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt' }, title);

  if (seo.enableStructuredData) {
    setJsonLdScript('craftolearn-structured-data', buildBaseGraph());
  }
}

interface RouteMetaPreset {
  title: string;
  description: string;
  collectionName?: string;
  learningResource?: boolean;
}

const ROUTE_META_MAP: Record<string, RouteMetaPreset> = {
  '/': {
    title: DEFAULT_SEO_SETTINGS.siteTitle,
    description: DEFAULT_SEO_SETTINGS.metaDescription,
  },
  '/kits': {
    title: 'Complete Project Kits — Arduino & ESP32 | CraftoLearn',
    description:
      'All-in-one pre-tested Arduino & ESP32 IoT project kits with 5-Step Learn wiring, working code & QR-verified STEM certificates across India.',
    collectionName: 'Complete Project Kits',
  },
  '/parts': {
    title: 'Electronic Components, Boards & Sensors India | CraftoLearn',
    description:
      'Buy bench-tested Arduino & ESP32 boards, sensors, motors, displays, breadboards & electronic spare parts online in India from CraftoLearn.',
    collectionName: 'Spare Parts & Electronic Components',
  },
  '/shop': {
    title: 'All Kits & Electronic Parts Catalog India | CraftoLearn',
    description:
      `Browse CraftoLearn’s full catalog of STEM project kits and boards with ₹${STANDARD_SHIPPING_FEE} flat shipping, free on orders of ₹${FREE_SHIPPING_THRESHOLD} and above.`,
    collectionName: 'CraftoLearn Hardware Catalog',
  },
  '/projects': {
    title: 'STEM Project Guides & Science Fair Kits | CraftoLearn',
    description:
      'Explore Arduino & ESP32 IoT school science fair and engineering project kits complete with tested wiring diagrams and firmware.',
    collectionName: 'STEM Project Guides',
  },
  '/guides': {
    title: 'DIY Electronics Guides, Wiring & Viva | CraftoLearn',
    description:
      'Free project overviews, Bill of Materials (BOM), wiring summaries, troubleshooting FAQs & viva previews for Arduino & ESP32 kits in India.',
    collectionName: 'Public Build Guides Hub',
    learningResource: true,
  },
  '/learn': {
    title: '5-Step Learn — Arduino & ESP32 Guides | CraftoLearn',
    description:
      'Follow CraftoLearn’s interactive 5-Step Learn flow: intro, checklist, tested code, wiring diagram, and QR-verified STEM certification.',
    collectionName: '5-Step Learn Hub',
    learningResource: true,
  },
  '/verify-certificate': {
    title: 'Verify Official STEM Certificate | CraftoLearn',
    description:
      'Verify an official CraftoLearn student STEM innovation certificate online using its unique credential ID.',
  },
  '/about': {
    title: 'About CraftoLearn — Hands-On STEM Labs by Origlena',
    description:
      'Learn how CraftoLearn by Origlena empowers Indian students, schools & makers with bench-tested electronics kits and guided 5-Step Learn labs.',
  },
  '/faq': {
    title: 'FAQ — Kits, Shipping & Certificates | CraftoLearn',
    description:
      'Answers on CraftoLearn DIY electronics kits, 5-Step Learn guides, Pan-India shipping, 7-day DOA replacements & verified certificates.',
  },
  '/contact': {
    title: 'Contact CraftoLearn Support — Orders & School Labs',
    description:
      'Reach the CraftoLearn hardware team for help with electronics kits, school bulk orders, tracking, or 5-Step Learn access in India.',
  },
  '/feedback': {
    title: 'Builder Feedback & Reviews | CraftoLearn',
    description:
      'Share verified feedback on your CraftoLearn DIY electronics kit or store experience. Reviews are published only after moderation.',
  },
  '/shipping': {
    title: 'Shipping Policy — Pan-India Delivery | CraftoLearn',
    description:
      `Pan-India ₹${STANDARD_SHIPPING_FEE} flat shipping, free on orders of ₹${FREE_SHIPPING_THRESHOLD} and above. Dispatch in 1–2 business days, delivery 3–7 days.`,
  },
  '/returns': {
    title: 'Returns & Replacement Policy (7-Day DOA) | CraftoLearn',
    description:
      'CraftoLearn 7-day defective/DOA replacement policy, eligibility & support for DIY electronics kits and boards across India.',
  },
  '/privacy': {
    title: 'Privacy Policy | CraftoLearn',
    description:
      'How CraftoLearn by Origlena collects, protects, and processes student account, shipping address, and order data.',
  },
  '/terms': {
    title: 'Terms of Service | CraftoLearn',
    description:
      'Terms and conditions for CraftoLearn storefront orders (Instant UPI only), 5-Step Learn access, and STEM certificates.',
  },
};

export function applyRouteSeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const p = normalizePath(pathname);
  const baseUrl = getCanonicalBaseUrl();
  const preset = ROUTE_META_MAP[p];
  const noindex = isNoIndexRoute(p);

  if (preset) {
    const isSearchOrFilterDuplicate =
      (p === '/shop' || p === '/kits' || p === '/parts') &&
      typeof window !== 'undefined' &&
      (() => {
        const sp = new URLSearchParams(window.location.search || '');
        const hasQ = Boolean((sp.get('q') || '').trim());
        const hasFilter = ['category', 'price', 'inStock', 'saved', 'sort'].some((k) =>
          Boolean((sp.get(k) || '').trim())
        );
        return hasQ || hasFilter;
      })();
    applySeoSettings(undefined, preset.title, preset.description, undefined, {
      canonicalPath: p,
      noindex: p === '/feedback' || isSearchOrFilterDuplicate,
      robotsDirective: p === '/feedback' || isSearchOrFilterDuplicate ? 'noindex, follow' : undefined,
    });
    if (preset.collectionName) {
      const graph: Record<string, unknown>[] = [
        {
          '@type': 'CollectionPage',
          name: preset.collectionName,
          description: preset.description,
          url: `${baseUrl}${p}`,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: preset.collectionName, item: `${baseUrl}${p}` },
          ],
        },
      ];
      if (preset.learningResource) {
        graph.push({
          '@type': 'LearningResource',
          name: 'CraftoLearn 5-Step Learn',
          description: preset.description,
          url: `${baseUrl}${p}`,
          learningResourceType: 'Interactive Hardware Tutorials & Wiring Guides',
          provider: {
            '@type': 'Organization',
            name: 'CraftoLearn',
            url: baseUrl,
          },
        });
      }
      setJsonLdScript('craftolearn-page-schema', {
        '@context': 'https://schema.org',
        '@graph': graph,
      });
    } else if (p === '/about') {
      setJsonLdScript('craftolearn-page-schema', {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: preset.title,
        description: preset.description,
        url: `${baseUrl}/about`,
      });
    } else if (p === '/contact') {
      setJsonLdScript('craftolearn-page-schema', {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: preset.title,
        description: preset.description,
        url: `${baseUrl}/contact`,
      });
    } else {
      setJsonLdScript('craftolearn-page-schema', null);
    }
    return;
  }

  const seoCategory = getSeoCategoryByPath(p);
  if (seoCategory) {
    applySeoSettings(
      undefined,
      seoCategory.title,
      seoCategory.metaDescription,
      seoCategory.keywords.split(',').map((k) => k.trim()).filter(Boolean),
      {
        canonicalPath: seoCategory.path,
        noindex: false,
      }
    );
    const parentPath = seoCategory.type === 'kit' ? '/kits' : '/parts';
    const parentName = seoCategory.type === 'kit' ? 'Complete Project Kits' : 'Spare Parts & Electronic Components';
    setJsonLdScript('craftolearn-page-schema', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: seoCategory.h1,
          description: seoCategory.metaDescription,
          url: `${baseUrl}${seoCategory.path}`,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: parentName, item: `${baseUrl}${parentPath}` },
            { '@type': 'ListItem', position: 3, name: seoCategory.label, item: `${baseUrl}${seoCategory.path}` },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: seoCategory.faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
      ],
    });
    return;
  }

  // Canonicalize /products/:slug -> /product/:slug client-side as well
  const canonicalPath = p.startsWith('/products/')
    ? `/product/${p.slice('/products/'.length)}`
    : p;

  // Dynamic detail routes receive authoritative SSR meta + JSON-LD from the server.
  // Do NOT clobber them with homepage defaults while the client bundle fetches data.
  const isDynamicDetailRoute =
    /^\/(?:product|products|projects|guides)\/[^/]+$/.test(p) && !noindex;
  if (isDynamicDetailRoute) {
    if (typeof document !== 'undefined') {
      const existingRobots =
        document.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
      const ssrIsNotFound = /\bnoindex\b/i.test(existingRobots);
      if (!ssrIsNotFound) {
        upsertLink('link[rel="canonical"]', { rel: 'canonical' }, `${baseUrl}${canonicalPath}`);
      }
    }
    return;
  }

  applySeoSettings(undefined, undefined, undefined, undefined, {
    canonicalPath,
    noindex,
  });
  if (noindex || p.startsWith('/track')) {
    setJsonLdScript('craftolearn-page-schema', null);
  }
}

export function applyCollectionStructuredData(params: {
  path: string;
  collectionName: string;
  description: string;
  items: Array<{
    name: string;
    urlPath: string;
    image?: string;
    price?: number;
  }>;
  parentBreadcrumb?: { name: string; path: string };
  faqs?: ReadonlyArray<{ question: string; answer: string }>;
}): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getCanonicalBaseUrl();
  const cleanPath = normalizePath(params.path);
  const pageUrl = `${baseUrl}${cleanPath}`;
  const rawItems = params.items || [];
  const itemLimit = cleanPath === '/shop' ? rawItems.length : 20;
  const listItems = rawItems
    .filter((i) => i.name && i.urlPath)
    .slice(0, itemLimit)
    .map((item, idx) => {
      const fullUrl = `${baseUrl}${item.urlPath.startsWith('/') ? item.urlPath : `/${item.urlPath}`}`;
      const productEntry: Record<string, unknown> = {
        '@type': 'Product',
        name: item.name,
        url: fullUrl,
      };
      if (item.image) {
        productEntry.image = /^https?:\/\//i.test(item.image)
          ? item.image
          : `${baseUrl}${item.image.startsWith('/') ? item.image : `/${item.image}`}`;
      }
      if (typeof item.price === 'number' && item.price > 0) {
        productEntry.offers = {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: item.price,
          url: fullUrl,
        };
      }
      return {
        '@type': 'ListItem',
        position: idx + 1,
        url: fullUrl,
        item: productEntry,
      };
    });

  const breadcrumbItems: Array<Record<string, unknown>> = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
  ];
  if (params.parentBreadcrumb) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: params.parentBreadcrumb.name,
      item: `${baseUrl}${normalizePath(params.parentBreadcrumb.path)}`,
    });
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: params.collectionName,
      item: pageUrl,
    });
  } else {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: params.collectionName,
      item: pageUrl,
    });
  }

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'CollectionPage',
      '@id': `${pageUrl}#collection`,
      name: params.collectionName,
      description: params.description,
      url: pageUrl,
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${pageUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
  ];

  if (listItems.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${pageUrl}#itemlist`,
      name: params.collectionName,
      numberOfItems: listItems.length,
      itemListElement: listItems,
    });
  }

  if (params.faqs && params.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${pageUrl}#faq`,
      mainEntity: params.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export function applyProductStructuredData(params: {
  name: string;
  description: string;
  slug: string;
  pathPrefix: '/product' | '/projects';
  categoryLabel: string;
  categoryPath: string;
  sku?: string;
  mpn?: string;
  gtin?: string;
  videoUrl?: string;
  videoUploadDate?: string;
  image?: string;
  images?: string[];
  price?: number;
  inStock?: boolean;
  isLearningKit?: boolean;
  reviewStats?: { averageRating: number; reviewCount: number };
}): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getCanonicalBaseUrl();
  const url = `${baseUrl}${params.pathPrefix}/${encodeURIComponent(params.slug)}`;
  const rawImg = params.image || params.images?.[0] || `${baseUrl}/brand/og-cover.png`;
  const normalizeImg = (src: string) =>
    /^https?:\/\//i.test(src) ? src : `${baseUrl}${src.startsWith('/') ? src : `/${src}`}`;
  const imgUrl = normalizeImg(rawImg);
  const imageList = Array.from(
    new Set(
      [imgUrl, ...(params.images || []).filter(Boolean).map(normalizeImg)]
    )
  ).slice(0, 6);

  const desc = (params.description || DEFAULT_SEO_SETTINGS.metaDescription)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const priceText =
    typeof params.price === 'number' && params.price > 0
      ? ` — ₹${params.price.toLocaleString('en-IN')}`
      : '';

  applySeoSettings(
    undefined,
    `${params.name}${priceText} | CraftoLearn`,
    desc,
    undefined,
    {
      canonicalPath: `${params.pathPrefix}/${params.slug}`,
      ogImage: imgUrl,
      ogType: 'product',
      noindex: false,
      priceAmount: params.price,
      priceCurrency: 'INR',
    }
  );

  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const schemaCategory =
    params.categoryPath === '/parts'
      ? 'Electronics > Circuit Boards & Components'
      : 'Electronics > DIY STEM Project Kits';

  const productSchema: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${baseUrl}/#product-${encodeURIComponent(params.slug)}`,
    name: params.name,
    description: params.description || desc,
    image: imageList,
    sku: params.sku || params.slug,
    category: schemaCategory,
    brand: {
      '@type': 'Brand',
      name: 'CraftoLearn',
    },
    url,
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
      url,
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
          addressCountry: STORE_SHIPPING_POLICY.countryCode,
        },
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

  // Only emit aggregateRating when real verified reviews exist — never fabricate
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
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: params.categoryLabel,
          item: `${baseUrl}${params.categoryPath}`,
        },
        { '@type': 'ListItem', position: 3, name: params.name, item: url },
      ],
    },
  ];

  if (params.isLearningKit || params.pathPrefix === '/projects') {
    graph.push({
      '@type': 'LearningResource',
      name: `${params.name} — 5-Step Learn Guide`,
      description: desc,
      url,
      learningResourceType: 'Interactive STEM Hardware Tutorial',
      educationalLevel: 'School & Engineering Students',
      provider: {
        '@id': `${baseUrl}/#organization`,
      },
    });
  }

  if (params.videoUrl && /^https:\/\//i.test(params.videoUrl.trim())) {
    const cleanVideoUrl = params.videoUrl.trim();
    const ytId = extractYouTubeVideoId(cleanVideoUrl);
    const parsedUpload = params.videoUploadDate ? new Date(params.videoUploadDate) : null;
    const uploadDate =
      parsedUpload && !Number.isNaN(parsedUpload.getTime())
        ? parsedUpload.toISOString().split('T')[0]
        : undefined;
    const videoNode: Record<string, unknown> = {
      '@type': 'VideoObject',
      name: `${params.name} Demo & Build Walkthrough`,
      description: desc,
      thumbnailUrl: ytId
        ? [`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`, imgUrl]
        : [imgUrl],
      contentUrl: cleanVideoUrl,
      embedUrl: ytId ? `https://www.youtube-nocookie.com/embed/${ytId}` : cleanVideoUrl,
      creator: {
        '@type': 'Organization',
        name: 'CraftoLearn',
        url: baseUrl,
      },
    };
    if (uploadDate) {
      videoNode.uploadDate = uploadDate;
    }
    graph.push(videoNode);
  }

  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export function applyGuideStructuredData(params: {
  slug: string;
  title: string;
  description: string;
  image?: string;
  estimatedTime?: string;
  steps: Array<{ name: string; text: string }>;
  faqs?: Array<{ question: string; answer: string }>;
}): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getCanonicalBaseUrl();
  const url = `${baseUrl}/guides/${encodeURIComponent(params.slug)}`;
  const rawImg = params.image || `${baseUrl}/brand/og-cover.png`;
  const imgUrl = /^https?:\/\//i.test(rawImg)
    ? rawImg
    : `${baseUrl}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`;
  const desc = (params.description || DEFAULT_SEO_SETTINGS.metaDescription)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  applySeoSettings(
    undefined,
    `${params.title} — Wiring & Build Guide | CraftoLearn`,
    desc,
    [
      'CraftoLearn',
      'Crafto Learn',
      `${params.title} guide`,
      'Arduino project guide India',
      'ESP32 wiring tutorial',
      'DIY electronics project',
    ],
    {
      canonicalPath: `/guides/${params.slug}`,
      ogImage: imgUrl,
      ogType: 'article',
      noindex: false,
    }
  );

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'HowTo',
      name: params.title,
      description: params.description || desc,
      image: imgUrl,
      url,
      ...(params.estimatedTime ? { totalTime: params.estimatedTime } : {}),
      step: (params.steps || []).slice(0, 12).map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
        { '@type': 'ListItem', position: 2, name: 'Build Guides', item: `${baseUrl}/guides` },
        { '@type': 'ListItem', position: 3, name: params.title, item: url },
      ],
    },
    {
      '@type': 'LearningResource',
      name: `${params.title} — Build Guide`,
      description: desc,
      url,
      learningResourceType: 'Public STEM Project Guide & BOM',
      educationalLevel: 'School & Engineering Students',
      provider: {
        '@type': 'Organization',
        name: 'CraftoLearn',
        url: baseUrl,
      },
    },
  ];

  if (params.faqs && params.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: params.faqs
        .filter((f) => f.question?.trim() && f.answer?.trim())
        .slice(0, 15)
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

  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export function applyFaqStructuredData(faqs: Array<{ question: string; answer: string }>): void {
  if (typeof document === 'undefined' || !Array.isArray(faqs) || faqs.length === 0) return;
  const mainEntity = faqs
    .filter((f) => f.question?.trim() && f.answer?.trim())
    .slice(0, 25)
    .map((f) => ({
      '@type': 'Question',
      name: f.question.trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer.trim(),
      },
    }));
  if (mainEntity.length === 0) return;
  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity,
  });
}

export function applyComparisonGuideStructuredData(guide: ComparisonGuideConfig): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getCanonicalBaseUrl();
  const canonicalUrl = `${baseUrl}${guide.path}`;
  applySeoSettings(
    undefined,
    guide.title,
    guide.metaDescription,
    guide.keywords.split(',').map((k) => k.trim()).filter(Boolean),
    {
      canonicalPath: guide.path,
      ogType: 'article',
      noindex: false,
    }
  );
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
        '@id': `${baseUrl}/#organization`,
      },
      publisher: {
        '@id': `${baseUrl}/#organization`,
      },
      inLanguage: 'en-IN',
      image: `${baseUrl}/brand/og-cover.png`,
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: `${baseUrl}/guides` },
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
  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

// Keep reference used for route discovery
export const ALL_SEO_CATEGORY_PATHS = ALL_SEO_CATEGORIES.map((c) => c.path);
