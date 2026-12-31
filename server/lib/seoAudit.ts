import {
  ALL_SEO_CATEGORIES,
  matchesSeoCategory,
  SeoCategoryConfig,
} from '../../src/config/seoCategories.js';
import { extractYouTubeVideoId } from '../../src/config/seoComparisonGuides.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLEAN_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface SeoAuditFinding {
  code:
    | 'INVALID_OR_UUID_SLUG'
    | 'THIN_DESCRIPTION'
    | 'MISSING_IMAGE'
    | 'INVALID_IMAGE_URL'
    | 'MISSING_BOX_CONTENTS'
    | 'MISSING_SPECS'
    | 'MISSING_FAQS'
    | 'INVALID_VIDEO_URL'
    | 'NO_SEO_CATEGORY_MATCH';
  severity: 'high' | 'medium' | 'low';
  message: string;
}

export interface ProductSeoAuditResult {
  score: number;
  passed: boolean;
  descriptionWordCount: number;
  matchedCategories: string[];
  hasValidVideoUrl: boolean;
  findings: SeoAuditFinding[];
}

export interface SeoAuditableProduct {
  id?: string | null;
  slug?: string | null;
  name?: string | null;
  description?: string | null;
  shortDescription?: string | null;
  category?: string | null;
  categoryName?: string | null;
  productType?: string | null;
  product_type?: string | null;
  thumbnail?: string | null;
  images?: unknown;
  includedItems?: unknown;
  boxContents?: unknown;
  whatsInTheBox?: unknown;
  specs?: unknown;
  specifications?: unknown;
  faqs?: unknown;
  demoVideoUrl?: string | null;
  videoUrl?: string | null;
  youtubeUrl?: string | null;
}

function countWords(text: string): number {
  const cleaned = String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(' ').filter(Boolean).length;
}

export function auditProductSeo(
  product: SeoAuditableProduct,
  liveCategories: readonly SeoCategoryConfig[] = ALL_SEO_CATEGORIES
): ProductSeoAuditResult {
  const findings: SeoAuditFinding[] = [];
  const slug = String(product.slug || '').trim();

  if (!slug || UUID_REGEX.test(slug) || !CLEAN_SLUG_REGEX.test(slug)) {
    findings.push({
      code: 'INVALID_OR_UUID_SLUG',
      severity: 'high',
      message: `Slug "${slug || '(empty)'}" must be lowercase hyphenated words (not a UUID).`,
    });
  }

  const descriptionWordCount = countWords(
    `${product.shortDescription || ''} ${product.description || ''}`
  );
  if (descriptionWordCount < 250) {
    findings.push({
      code: 'THIN_DESCRIPTION',
      severity: descriptionWordCount < 60 ? 'high' : 'medium',
      message: `Description has ${descriptionWordCount} word(s); target 250+ words for non-brand competitiveness.`,
    });
  }

  const rawImages = Array.isArray(product.images)
    ? product.images.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const primaryImage = String(product.thumbnail || rawImages[0] || '').trim();
  if (!primaryImage) {
    findings.push({
      code: 'MISSING_IMAGE',
      severity: 'high',
      message: 'Product requires at least 1 valid https:// thumbnail image.',
    });
  } else if (!/^https:\/\//i.test(primaryImage)) {
    findings.push({
      code: 'INVALID_IMAGE_URL',
      severity: 'medium',
      message: `Thumbnail "${primaryImage}" should be an absolute https:// URL.`,
    });
  }

  const boxRaw =
    (Array.isArray(product.boxContents) && product.boxContents) ||
    (Array.isArray(product.whatsInTheBox) && product.whatsInTheBox) ||
    (Array.isArray(product.includedItems) && product.includedItems) ||
    [];
  if (boxRaw.length === 0) {
    findings.push({
      code: 'MISSING_BOX_CONTENTS',
      severity: 'medium',
      message: 'Structured "What\'s in the Box" items are missing.',
    });
  }

  const specsRaw = Array.isArray(product.specs)
    ? product.specs
    : Array.isArray(product.specifications)
      ? product.specifications
      : product.specifications && typeof product.specifications === 'object'
        ? Object.keys(product.specifications)
        : [];
  if (specsRaw.length === 0) {
    findings.push({
      code: 'MISSING_SPECS',
      severity: 'medium',
      message: 'Structured Technical Specifications are missing.',
    });
  }

  const faqsRaw = Array.isArray(product.faqs)
    ? product.faqs.filter((f: any) => f?.question && f?.answer)
    : [];
  if (faqsRaw.length === 0) {
    findings.push({
      code: 'MISSING_FAQS',
      severity: 'low',
      message: 'Product FAQs are empty; add real buyer Q&As to help conversion.',
    });
  }

  const rawVideoUrl = String(
    product.demoVideoUrl || product.videoUrl || product.youtubeUrl || ''
  ).trim();
  let hasValidVideoUrl = false;
  if (rawVideoUrl) {
    if (extractYouTubeVideoId(rawVideoUrl)) {
      hasValidVideoUrl = true;
    } else {
      findings.push({
        code: 'INVALID_VIDEO_URL',
        severity: 'medium',
        message: `demoVideoUrl "${rawVideoUrl}" is not a valid YouTube video URL.`,
      });
    }
  }

  const pType =
    (product.productType || product.product_type) === 'part' ? 'part' : 'kit';
  const blob = `${product.name || ''} ${product.categoryName || product.category || ''} ${
    product.shortDescription || ''
  } ${product.description || ''}`;
  const matchedCategories = (liveCategories || [])
    .filter((cat) => cat.type === pType && matchesSeoCategory(blob, cat))
    .map((cat) => cat.path);

  if (matchedCategories.length === 0) {
    findings.push({
      code: 'NO_SEO_CATEGORY_MATCH',
      severity: 'low',
      message: `Product does not match any indexable ${pType === 'kit' ? '/kits/*' : '/parts/*'} SEO sub-category.`,
    });
  }

  const penalty = findings.reduce(
    (sum, f) => sum + (f.severity === 'high' ? 25 : f.severity === 'medium' ? 12 : 5),
    0
  );
  const score = Math.max(0, 100 - penalty);

  return {
    score,
    passed: findings.filter((f) => f.severity === 'high').length === 0 && findings.length === 0,
    descriptionWordCount,
    matchedCategories,
    hasValidVideoUrl,
    findings,
  };
}
