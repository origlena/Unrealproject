import { BRAND } from '../config/brand';

export const CANONICAL_SITE_URL = 'https://www.craftolearn.in';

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
  siteTitle: 'CraftoLearn — DIY Electronics Kits, Arduino & ESP32 Parts | Learn · Build · Innovate',
  metaDescription:
    'Buy pre-tested DIY electronics project kits, Arduino, ESP32, sensors & spare parts in India with step-by-step wiring guides, working code, Digital Lab & verified STEM certificates.',
  keywords: [
    'CraftoLearn',
    'CraftoLearn India',
    'CraftoLearn official website',
    'DIY electronics kits India',
    'Arduino project kits for beginners',
    'ESP32 IoT development kits',
    'robotics kits for school students',
    'electronics spare parts online India',
    'school science exhibition kits',
    'STEM educational kits India',
    'step by step hardware tutorials',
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
  const configured = String(BRAND.siteUrl || CANONICAL_SITE_URL).trim().replace(/\/+$/, '');
  return configured || CANONICAL_SITE_URL;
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
    p.startsWith('/checkout/success/') ||
    p === '/login' ||
    p === '/signup' ||
    p === '/forgot-password' ||
    p === '/reset-password' ||
    p.startsWith('/certificate/')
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

function upsertCanonical(href: string) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function setJsonLdScript(id: string, payload: Record<string, unknown> | null) {
  const existing = document.querySelector(`#${id}`);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  let script = existing;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.setAttribute('type', 'application/ld+json');
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

function buildBaseGraph(): Record<string, unknown> {
  const baseUrl = getCanonicalBaseUrl();
  const org: Record<string, unknown> = {
    '@type': 'Organization',
    name: BRAND.name || 'CraftoLearn',
    alternateName: 'Origlena Labs',
    url: baseUrl,
    logo: `${baseUrl}/brand/logo-mark.png`,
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
        name: BRAND.name || 'CraftoLearn',
        url: baseUrl,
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
  }
) {
  if (typeof document === 'undefined') return;
  const seo = settings || getSeoSettings();
  const baseUrl = getCanonicalBaseUrl();
  const title = pageTitle || seo.siteTitle;
  const description = pageDescription || seo.metaDescription;
  const keywordsList = pageKeywords && pageKeywords.length > 0 ? pageKeywords : seo.keywords;
  const canonicalPath = options?.canonicalPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const canonicalUrl = `${baseUrl}${normalizePath(canonicalPath)}`;
  const rawOg = options?.ogImage || seo.ogImage || DEFAULT_SEO_SETTINGS.ogImage;
  const ogImage = /^https?:\/\//i.test(rawOg) ? rawOg : `${baseUrl}${rawOg.startsWith('/') ? rawOg : `/${rawOg}`}`;
  const noindex = options?.noindex ?? isNoIndexRoute(canonicalPath);

  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description' }, description);
  upsertMeta('meta[name="keywords"]', { name: 'keywords' }, keywordsList.join(', '));
  upsertMeta(
    'meta[name="robots"]',
    { name: 'robots' },
    noindex ? 'noindex, nofollow' : seo.robotsDirective || DEFAULT_SEO_SETTINGS.robotsDirective
  );
  upsertCanonical(canonicalUrl);

  upsertMeta('meta[property="og:type"]', { property: 'og:type' }, options?.ogType || 'website');
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description);
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, ogImage);

  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, ogImage);

  if (seo.enableStructuredData) {
    setJsonLdScript('craftolearn-structured-data', buildBaseGraph());
  }
}

interface RouteMetaPreset {
  title: string;
  description: string;
  collectionName?: string;
}

const ROUTE_META_MAP: Record<string, RouteMetaPreset> = {
  '/': {
    title: DEFAULT_SEO_SETTINGS.siteTitle,
    description: DEFAULT_SEO_SETTINGS.metaDescription,
  },
  '/kits': {
    title: 'Complete Project Kits — Arduino, ESP32 & Robotics | CraftoLearn',
    description:
      'Shop pre-tested DIY STEM project kits with included Digital Lab access, wiring diagrams, working code & verified certificates across India.',
    collectionName: 'Complete Project Kits',
  },
  '/parts': {
    title: 'Electronics Spare Parts & Sensors — Arduino, ESP32 & Modules | CraftoLearn',
    description:
      'Order genuine electronics components, sensors, microcontrollers, breadboards, motors & jumper wires for student projects and robotics labs.',
    collectionName: 'Electronics Spare Parts & Modules',
  },
  '/shop': {
    title: 'Shop DIY Electronics Kits & Spare Parts | CraftoLearn',
    description:
      'Browse CraftoLearn complete STEM project kits, development boards, sensors, actuators & genuine hardware spare parts.',
    collectionName: 'CraftoLearn Hardware Catalog',
  },
  '/projects': {
    title: 'STEM Project Guides & Build Kits | CraftoLearn',
    description:
      'Explore beginner to advanced Arduino, ESP32 IoT, robotics & school science exhibition project builds with full documentation.',
    collectionName: 'STEM Projects',
  },
  '/learn': {
    title: 'Digital Lab & Step-by-Step Build Guides | CraftoLearn',
    description:
      'Interactive wiring guides, pinouts, firmware code, offline lab mode & project milestone submissions for CraftoLearn kit owners.',
    collectionName: 'Digital Lab & Learning Hub',
  },
  '/verify-certificate': {
    title: 'Verify STEM Certificate | CraftoLearn',
    description:
      'Instantly verify an official CraftoLearn student STEM innovation certificate using its unique credential ID.',
  },
  '/about': {
    title: 'About CraftoLearn — Hands-On STEM Education by Origlena Labs',
    description:
      'Learn how CraftoLearn empowers Indian students, schools, and makers with pre-tested DIY electronics kits and interactive Digital Labs.',
  },
  '/faq': {
    title: 'Frequently Asked Questions — Kits, Shipping & Digital Lab | CraftoLearn',
    description:
      'Answers about CraftoLearn electronics kits, QR Digital Lab guides, delivery timelines, returns, and student certificates.',
  },
  '/contact': {
    title: 'Contact CraftoLearn Support',
    description:
      'Get help with STEM project kits, school bulk orders, component sourcing, order tracking, or Digital Lab access.',
  },
  '/shipping': {
    title: 'Shipping Policy | CraftoLearn',
    description:
      'Delivery zones, free shipping thresholds, dispatch timelines, and courier tracking policies for CraftoLearn hardware orders.',
  },
  '/returns': {
    title: 'Returns & Refund Policy | CraftoLearn',
    description:
      'CraftoLearn replacement, damaged-component support, and refund policy for DIY electronics kits and spare parts.',
  },
  '/privacy': {
    title: 'Privacy Policy | CraftoLearn',
    description:
      'How CraftoLearn collects, protects, and uses customer account, delivery address, and order information.',
  },
  '/terms': {
    title: 'Terms of Service | CraftoLearn',
    description:
      'Terms and conditions governing purchases, Digital Lab licenses, certificates, and use of CraftoLearn.',
  },
};

export function applyRouteSeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const p = normalizePath(pathname);
  const baseUrl = getCanonicalBaseUrl();
  const preset = ROUTE_META_MAP[p];
  const noindex = isNoIndexRoute(p);

  if (preset) {
    applySeoSettings(undefined, preset.title, preset.description, undefined, {
      canonicalPath: p,
      noindex: false,
    });
    if (preset.collectionName) {
      setJsonLdScript('craftolearn-page-schema', {
        '@context': 'https://schema.org',
        '@graph': [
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
        ],
      });
    } else {
      setJsonLdScript('craftolearn-page-schema', null);
    }
    return;
  }

  // Dynamic routes (/product/*, /projects/*) manage their own rich schema after data loads;
  // immediately apply safe robots/canonical here.
  applySeoSettings(undefined, undefined, undefined, undefined, {
    canonicalPath: p,
    noindex,
  });
  if (noindex || p.startsWith('/track')) {
    setJsonLdScript('craftolearn-page-schema', null);
  }
}

export function applyProductStructuredData(params: {
  name: string;
  description: string;
  slug: string;
  pathPrefix: '/product' | '/projects';
  categoryLabel: string;
  categoryPath: string;
  sku?: string;
  image?: string;
  price?: number;
  inStock?: boolean;
}): void {
  if (typeof document === 'undefined') return;
  const baseUrl = getCanonicalBaseUrl();
  const url = `${baseUrl}${params.pathPrefix}/${encodeURIComponent(params.slug)}`;
  const rawImg = params.image || `${baseUrl}/brand/og-cover.png`;
  const imgUrl = /^https?:\/\//i.test(rawImg)
    ? rawImg
    : `${baseUrl}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`;
  const desc = (params.description || DEFAULT_SEO_SETTINGS.metaDescription).slice(0, 160);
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
    }
  );

  const productSchema: Record<string, unknown> = {
    '@type': 'Product',
    name: params.name,
    description: params.description || desc,
    image: [imgUrl],
    sku: params.sku || params.slug,
    brand: {
      '@type': 'Brand',
      name: 'CraftoLearn',
    },
    url,
  };

  if (typeof params.price === 'number' && params.price > 0) {
    productSchema.offers = {
      '@type': 'Offer',
      url,
      priceCurrency: 'INR',
      price: params.price,
      availability: params.inStock === false
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    };
  }

  setJsonLdScript('craftolearn-page-schema', {
    '@context': 'https://schema.org',
    '@graph': [
      productSchema,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: params.categoryLabel, item: `${baseUrl}${params.categoryPath}` },
          { '@type': 'ListItem', position: 3, name: params.name, item: url },
        ],
      },
    ],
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
