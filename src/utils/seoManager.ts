import { BRAND } from '../config/brand';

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
  siteTitle: "CraftoLearn — Official Website | DIY Project Kits, Arduino & ESP32 IoT STEM Kits India",
  metaDescription: "CraftoLearn is India's leading project-based STEM learning platform. Buy DIY project kits with verified certificates, Arduino & ESP32 IoT development kits, robotics kits for students, and step-by-step hardware tutorials.",
  keywords: [
    // Primary Brand Tags
    "CraftoLearn",
    "CraftoLearn India",
    "CraftoLearn official website",
    "CraftoLearn project kits",
    // Physical Project Kits & Hardware Tags
    "DIY project kits with certificate",
    "Arduino project kits for beginners",
    "ESP32 IoT development kits",
    "Robotics kits for school students",
    "Buy engineering project kits online",
    "School science exhibition kits",
    "STEM educational kits India",
    "Electronics components learning kit",
    // Learning Materials & Course Tags
    "Project based learning platform",
    "Step by step hardware tutorials",
    "IoT learning materials pdf",
    "Robotics and coding courses for kids",
    "Learn electronics by doing",
    "Hands on engineering practical guide",
    // Certification & Achievement Tags
    "Verified technology certificates",
    "Free certificate with project kits",
    "Student innovation certificates",
    "Skill certification for electronics",
    // Long-Tail & Geo-Targeted Keywords
    "Best project kit website in India",
    "Low cost school science projects with documentation",
    "How to build IoT projects from scratch",
    "SEO"
  ],
  ogImage: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=1200&auto=format&fit=crop&q=80",
  googleSearchConsoleVerification: "craftolearn-gsc-verification-code-120pct",
  bingVerification: "craftolearn-bing-verification-120pct",
  robotsDirective: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
  enableStructuredData: true,
  customHeaderScripts: ""
};

const SEO_STORAGE_KEY = 'craftolearn_admin_seo_settings_v1';

export function getSeoSettings(): SeoSettings {
  try {
    const stored = localStorage.getItem(SEO_STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_SEO_SETTINGS, ...JSON.parse(stored) };
    }
  } catch (err) {
    console.warn("Failed to load SEO settings from storage:", err);
  }
  return DEFAULT_SEO_SETTINGS;
}

export function saveSeoSettings(settings: SeoSettings): void {
  try {
    localStorage.setItem(SEO_STORAGE_KEY, JSON.stringify(settings));
    applySeoSettings(settings);
  } catch (err) {
    console.error("Failed to save SEO settings:", err);
  }
}

export function applySeoSettings(settings?: SeoSettings, pageTitle?: string, pageDescription?: string, pageKeywords?: string[]) {
  const seo = settings || getSeoSettings();
  const title = pageTitle || seo.siteTitle;
  const description = pageDescription || seo.metaDescription;
  const keywordsList = pageKeywords && pageKeywords.length > 0 ? pageKeywords : seo.keywords;

  // Update document title
  document.title = title;

  // Update or create meta description
  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement('meta');
    metaDesc.setAttribute('name', 'description');
    document.head.appendChild(metaDesc);
  }
  metaDesc.setAttribute('content', description);

  // Update or create meta keywords
  let metaKeywords = document.querySelector('meta[name="keywords"]');
  if (!metaKeywords) {
    metaKeywords = document.createElement('meta');
    metaKeywords.setAttribute('name', 'keywords');
    document.head.appendChild(metaKeywords);
  }
  metaKeywords.setAttribute('content', keywordsList.join(', '));

  // Update OpenGraph
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', title);

  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', description);

  const ogImage = document.querySelector('meta[property="og:image"]');
  if (ogImage) ogImage.setAttribute('content', seo.ogImage);

  // Update Robots
  let robots = document.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement('meta');
    robots.setAttribute('name', 'robots');
    document.head.appendChild(robots);
  }
  robots.setAttribute('content', seo.robotsDirective);

  // Inject Structured Data JSON-LD if enabled
  if (seo.enableStructuredData) {
    let scriptTag = document.querySelector('#craftolearn-structured-data');
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'craftolearn-structured-data';
      scriptTag.setAttribute('type', 'application/ld+json');
      document.head.appendChild(scriptTag);
    }
    const baseUrl = BRAND.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    const structuredData = {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": BRAND.name,
      "legalName": BRAND.isPlaceholderContact(BRAND.legalName) ? undefined : BRAND.legalName,
      "url": baseUrl,
      ...(baseUrl ? { "logo": `${baseUrl}/logo.png` } : {}),
      "contactPoint": {
        "@type": "ContactPoint",
        "telephone": BRAND.isPlaceholderContact(BRAND.supportPhone) ? undefined : BRAND.supportPhone,
        "email": BRAND.isPlaceholderContact(BRAND.supportEmail) ? undefined : BRAND.supportEmail,
        "contactType": "Customer Support",
        "areaServed": "IN",
        "availableLanguage": ["English", "Hindi", "Bengali"]
      }
    };
    scriptTag.textContent = JSON.stringify(structuredData);
  }
}
