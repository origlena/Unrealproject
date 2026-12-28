import crypto from 'node:crypto';
import type { NormalizedToolDef } from './aiProviders.js';
import {
  isUuidString,
  resolveEffectiveProductType,
  slugifyTitle,
  syncAllKitsToProjects,
  syncProductKitToProject,
} from './catalogSync.js';
import { STORE_POLICIES, rowToDocument } from './storePolicy.js';
import { orderHasDigitalLab } from './orderLab.js';
import { notifyOrderStatusUpdated } from './notifications.js';
import { resolvePushChannelId, sendPushToTokens, sendPushToUser } from './push.js';
import { isSupabaseMissingTableError } from './supabaseAdmin.js';

export type ToolTier = 1 | 2 | 3 | 4;

export interface DraftArtifactCard {
  entityType: 'kit' | 'part' | 'lab_curriculum' | 'coupon' | 'faq' | 'announcement';
  id: string;
  slug?: string;
  title: string;
  sku?: string;
  price?: number;
  mrp?: number;
  status: string;
  editorTab: string;
  entityId?: string;
  warnings: string[];
  meta?: Record<string, any>;
}

export interface PendingActionProposal {
  actionToken: string;
  actionType:
    | 'update_product_pricing_stock'
    | 'update_product_details'
    | 'unlink_part_from_lab'
    | 'bulk_update_stock_or_price'
    | 'sync_kits_to_labs'
    | 'toggle_coupon'
    | 'send_broadcast'
    | 'update_order_tracking';
  title: string;
  summary: string;
  before: Record<string, any>;
  after: Record<string, any>;
  warnings: string[];
  expiresAt: string;
  targetAdminTab: string;
}

export interface QuickLinkPill {
  label: string;
  tab: string;
  entityId?: string;
  riskLevel?: 'high' | 'info';
  reason?: string;
}

export interface CatalogIssueItem {
  index: number;
  id: string;
  productId: string;
  name: string;
  sku: string;
  slug: string;
  productType: 'kit' | 'part';
  issueCode:
    | 'MISSING_IMAGES'
    | 'UUID_OR_BAD_SLUG'
    | 'THIN_DESCRIPTION'
    | 'PART_LINKED_TO_LAB'
    | 'KIT_MISSING_LAB_SYNC'
    | 'KIT_EMPTY_CURRICULUM'
    | 'INVALID_MARGIN'
    | 'LOW_OR_ZERO_STOCK'
    | 'DRAFT_READY_CHECK';
  severity: 'high' | 'medium' | 'low';
  detail: string;
  fixableAction: string | null;
  fixPrompt: string;
}

export interface LastToolContext {
  productRefs?: Array<{
    index?: number;
    id: string;
    name: string;
    sku?: string;
    slug?: string;
    productType?: string;
  }>;
  issueRefs?: CatalogIssueItem[];
  updatedAt?: string;
}

export interface AgentToolContext {
  supabase: any;
  adminUser: { uid: string; email?: string; name?: string };
  actionSecret?: string;
  onInvalidateSeoCache?: () => void;
  lastToolContext?: LastToolContext;
  createdDrafts: DraftArtifactCard[];
  pendingActions: PendingActionProposal[];
  quickLinks: QuickLinkPill[];
}

export interface ToolExecutionResult {
  tier: ToolTier;
  ok: boolean;
  summary: string;
  data: Record<string, any>;
}

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const ACTION_TOKEN_TTL_MS = 10 * 60 * 1000;

function getActionSigningSecret(override?: string): string {
  const candidate =
    override ||
    process.env.ADMIN_AI_ACTION_SECRET ||
    process.env.WEBHOOK_SECRET ||
    process.env.SUPABASE_SECRET_KEY ||
    EPHEMERAL_FALLBACK_SECRET;
  return crypto.createHash('sha256').update(`craftolearn-admin-ai:${candidate}`).digest('hex');
}

export interface ActionTokenPayload {
  v: 1;
  nonce: string;
  adminUserId: string;
  actionType: PendingActionProposal['actionType'];
  payload: Record<string, any>;
  exp: number;
}

export function signAdminActionToken(
  params: {
    adminUserId: string;
    actionType: PendingActionProposal['actionType'];
    payload: Record<string, any>;
    nowMs?: number;
    ttlMs?: number;
  },
  secretOverride?: string
): { token: string; expiresAt: string } {
  const now = params.nowMs ?? Date.now();
  const exp = now + (params.ttlMs ?? ACTION_TOKEN_TTL_MS);
  const body: ActionTokenPayload = {
    v: 1,
    nonce: crypto.randomBytes(8).toString('hex'),
    adminUserId: String(params.adminUserId),
    actionType: params.actionType,
    payload: params.payload,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getActionSigningSecret(secretOverride))
    .update(encoded, 'utf8')
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyAdminActionToken(
  token: string,
  expectedAdminUserId: string,
  secretOverride?: string,
  nowMs: number = Date.now()
): { valid: true; data: ActionTokenPayload } | { valid: false; error: string } {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: 'Malformed action token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getActionSigningSecret(secretOverride))
    .update(encoded, 'utf8')
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, error: 'Invalid action token signature.' };
  }

  let parsed: ActionTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Corrupted action token payload.' };
  }

  if (parsed?.v !== 1 || !parsed?.actionType || !parsed?.payload) {
    return { valid: false, error: 'Invalid action token format.' };
  }
  if (typeof parsed.exp !== 'number' || parsed.exp < nowMs) {
    return { valid: false, error: 'Action proposal expired. Please ask the copilot to propose it again.' };
  }
  if (String(parsed.adminUserId) !== String(expectedAdminUserId)) {
    return { valid: false, error: 'Action token belongs to a different administrator.' };
  }

  return { valid: true, data: parsed };
}

// =========================================================================
// Sanitization Helpers
// =========================================================================

function s(val: unknown, maxLen = 500): string {
  if (val == null) return '';
  return String(val).trim().slice(0, maxLen);
}

function posNum(val: unknown, fallback = 0, max = 10_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(0, n));
}

function nonNegInt(val: unknown, fallback = 0, max = 100_000): number {
  return Math.floor(posNum(val, fallback, max));
}

function sanitizeSafeUrl(raw: unknown): string | null {
  const val = s(raw, 500);
  if (!val) return null;
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeStringArray(raw: unknown, maxItems = 30, maxLen = 240): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => s(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeFaqs(raw: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((f: any) => ({
      question: s(f?.question || f?.q, 240),
      answer: s(f?.answer || f?.a, 800),
    }))
    .filter((f) => f.question && f.answer)
    .slice(0, 15);
}

function sanitizeSpecs(raw: unknown): Array<{ label: string; value: string }> {
  if (Array.isArray(raw)) {
    return raw
      .map((item: any) => ({
        label: s(item?.label || item?.key || item?.name, 80),
        value: s(item?.value, 240),
      }))
      .filter((x) => x.label && x.value)
      .slice(0, 30);
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw)
      .map(([k, v]) => ({ label: s(k, 80), value: s(v, 240) }))
      .filter((x) => x.label && x.value)
      .slice(0, 30);
  }
  return [];
}

function makeShortId(prefix = 'ai'): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

async function ensureUniqueProductSlug(supabase: any, baseSlug: string): Promise<string> {
  const clean = slugifyTitle(baseSlug) || `item-${crypto.randomBytes(3).toString('hex')}`;
  const { data } = await supabase.from('products').select('id, slug').limit(500);
  const existing = new Set(
    (Array.isArray(data) ? data : []).map((r: any) => String(r?.slug || '').toLowerCase()).filter(Boolean)
  );
  if (!existing.has(clean.toLowerCase())) return clean;
  for (let i = 2; i <= 50; i++) {
    const candidate = `${clean}-${i}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return `${clean}-${crypto.randomBytes(2).toString('hex')}`;
}

async function nextSequentialSku(supabase: any, prefix: 'CL-KIT' | 'CL-PRT'): Promise<string> {
  const { data } = await supabase.from('products').select('data').limit(500);
  let maxNum = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const row of Array.isArray(data) ? data : []) {
    const sku = String(row?.data?.sku || '').trim();
    const m = sku.match(re);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

function isOptionalSchemaError(err: any): boolean {
  if (isSupabaseMissingTableError(err)) return true;
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('could not find') ||
    (msg.includes('column') && msg.includes('does not exist'))
  );
}

async function safeSelectTable(
  supabase: any,
  table: string,
  selectCols = '*',
  limit = 500,
  optional = false
): Promise<any[]> {
  try {
    const { data, error } = await supabase.from(table).select(selectCols).limit(limit);
    if (error) {
      if (optional ? isOptionalSchemaError(error) : isSupabaseMissingTableError(error)) {
        return [];
      }
      throw error;
    }
    return Array.isArray(data) ? data : [];
  } catch (err: any) {
    if (optional ? isOptionalSchemaError(err) : isSupabaseMissingTableError(err)) {
      return [];
    }
    throw err;
  }
}

async function findProductByIdOrSlug(
  supabase: any,
  idOrSlug: string,
  lastToolContext?: LastToolContext
): Promise<any | null> {
  let needle = s(idOrSlug, 160);
  if (!needle) return null;

  // Resolve shorthand like "issue #1", "#1", "1" against recent audit issueRefs / productRefs
  const issueMatch = needle.match(/^(?:issue\s*)?#?(\d+)$/i);
  if (issueMatch && lastToolContext) {
    const idx = Number.parseInt(issueMatch[1], 10);
    const matchedIssue = lastToolContext.issueRefs?.find((it) => it.index === idx);
    if (matchedIssue?.productId) {
      needle = matchedIssue.productId;
    } else {
      const matchedRef = lastToolContext.productRefs?.find((it) => it.index === idx);
      if (matchedRef?.id) needle = matchedRef.id;
    }
  }

  const { data: byId } = await supabase.from('products').select('*').eq('id', needle).maybeSingle();
  if (byId) return byId;
  const { data: bySlug } = await supabase.from('products').select('*').eq('slug', needle).maybeSingle();
  if (bySlug) return bySlug;

  const all = await safeSelectTable(supabase, 'products', '*', 500);
  const lower = needle.toLowerCase();
  return (
    all.find(
      (r) =>
        String(r?.id || '').toLowerCase() === lower ||
        String(r?.slug || '').toLowerCase() === lower ||
        String(r?.data?.slug || '').toLowerCase() === lower ||
        String(r?.data?.sku || '').toLowerCase() === lower ||
        String(r?.name || r?.data?.name || '').toLowerCase() === lower
    ) || null
  );
}

// =========================================================================
// Normalized Tool Definitions (All 19 Tools Across Tiers 1–4)
// =========================================================================

export const ADMIN_AGENT_TOOL_DEFS: NormalizedToolDef[] = [
  // Tier 1
  {
    name: 'analyze_store_metrics',
    description:
      'Tier 1 (Read): Computes revenue (INR), paid/pending/failed orders, AOV, Kit vs Spare Part split, top SKUs, daily revenue trend, coupon impact, and shipping fees.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Lookback window in days (default 30, max 365).' },
        startDate: { type: 'string', description: 'Optional ISO start date filter.' },
        endDate: { type: 'string', description: 'Optional ISO end date filter.' },
      },
    },
  },
  {
    name: 'get_pending_ops_queue',
    description:
      'Tier 1 (Read): Actionable ops queue — pending manual 12-digit UTRs, unmatched UPI credits, paid orders waiting to pack/ship, low-stock (<=3), out-of-stock (0), unread feedback, and pending reviews.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'audit_catalog_health',
    description:
      'Tier 1 (Read): Full SEO & catalog audit across products and projects — missing images, UUID slugs, unsynced kits, kits with 0 lab modules, spare parts with linked slugs, invalid margins (price > mrp), missing descriptions/specs/FAQs, and drafts.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'search_catalog',
    description:
      'Tier 1 (Read): Filtered lookup across all Draft & Published Kits and Spare Parts with pricing, stock, SKU, slug, image count, and lab module count.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term matching name, SKU, slug, or category.' },
        productType: { type: 'string', enum: ['kit', 'part', 'all'] },
        status: { type: 'string', enum: ['published', 'draft', 'archived', 'all'] },
        maxStock: { type: 'number', description: 'Only return items with stock <= maxStock.' },
      },
    },
  },
  {
    name: 'search_orders',
    description:
      'Tier 1 (Read): Inspects recent orders by ID, email, customer name, UTR, or status including hasDigitalLab and tracking info.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        status: { type: 'string' },
        paymentStatus: { type: 'string' },
        limit: { type: 'number', description: 'Max orders to return (default 20, max 50).' },
      },
    },
  },
  {
    name: 'analyze_feedback_and_reviews',
    description:
      'Tier 1 (Read): Summarizes customer feedback, inquiries, ratings, and product reviews to surface pain points and kit requests.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max records to inspect (default 50, max 150).' },
      },
    },
  },
  {
    name: 'list_storefront_and_marketing',
    description:
      'Tier 1 (Read): Reads coupons (with usage counts), hero banners, announcements, FAQs, and recent notifications.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  // Tier 2
  {
    name: 'draft_project_kit',
    description:
      'Tier 2 (Safe Draft): Creates a new Project Kit strictly as status="draft" in public.products (product_type="kit") with clean SEO slug, CL-KIT-XXX SKU, and auto-syncs to public.projects.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Product kit title.' },
        categoryName: { type: 'string' },
        price: { type: 'number', description: 'Selling price in INR.' },
        mrp: { type: 'number', description: 'MRP / compare-at price in INR.' },
        stock: { type: 'number', description: 'Initial stock count (default 10).' },
        difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
        buildTime: { type: 'string', description: 'e.g. "2 - 3 Hours"' },
        shortDescription: { type: 'string' },
        description: { type: 'string' },
        inTheBox: { type: 'array', items: { type: 'string' } },
        specs: { type: 'object', description: 'Key/value hardware specs.' },
        idealFor: { type: 'array', items: { type: 'string' } },
        faqs: {
          type: 'array',
          items: {
            type: 'object',
            properties: { question: { type: 'string' }, answer: { type: 'string' } },
          },
        },
        tags: { type: 'array', items: { type: 'string' } },
        includeLabOutline: { type: 'boolean' },
      },
      required: ['name', 'price', 'shortDescription', 'description'],
    },
  },
  {
    name: 'draft_spare_part',
    description:
      'Tier 2 (Safe Draft): Creates a Spare Part strictly as status="draft" with product_type="part" and linkedProjectSlug=null (never unlocks Digital Lab).',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        categoryName: { type: 'string' },
        price: { type: 'number' },
        mrp: { type: 'number' },
        stock: { type: 'number' },
        shortDescription: { type: 'string' },
        description: { type: 'string' },
        specs: { type: 'object' },
        tags: { type: 'array', items: { type: 'string' } },
        sku: { type: 'string' },
      },
      required: ['name', 'price', 'shortDescription', 'description'],
    },
  },
  {
    name: 'bulk_draft_spare_parts',
    description:
      'Tier 2 (Safe Draft): Drafts up to 10 spare parts in one batch (each strictly status="draft", product_type="part", linkedProjectSlug=null).',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'Up to 10 spare parts.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              categoryName: { type: 'string' },
              price: { type: 'number' },
              mrp: { type: 'number' },
              stock: { type: 'number' },
              shortDescription: { type: 'string' },
              description: { type: 'string' },
              specs: { type: 'object' },
              tags: { type: 'array', items: { type: 'string' } },
              sku: { type: 'string' },
            },
            required: ['name', 'price', 'shortDescription', 'description'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'draft_lab_curriculum',
    description:
      'Tier 2 (Safe Draft): Drafts or merges Digital Lab curriculum modules, wiring notes, starter code, troubleshooting, viva Q&A, and safety notes onto a Kit project (strictly rejects spare parts; sets needsBenchVerification=true).',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string' },
        modules: { type: 'array', items: { type: 'object' } },
        wiringNotes: { type: 'array', items: { type: 'string' } },
        starterCode: { type: 'string' },
        testingInstructions: { type: 'string' },
        troubleshooting: { type: 'array', items: { type: 'object' } },
        vivaQuestions: { type: 'array', items: { type: 'object' } },
        safetyNotes: { type: 'array', items: { type: 'string' } },
      },
      required: ['productIdOrSlug', 'modules'],
    },
  },
  {
    name: 'draft_complete_kit_bundle',
    description:
      'Tier 2 (Safe Draft): Atomically drafts a complete Project Kit (status="draft", product_type="kit") AND populates its Digital Lab curriculum (modules, ESP32 3.3V vs Arduino 5V wiring safety, starter code, testing steps, troubleshooting, viva Q&A) with needsBenchVerification=true.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Project kit title.' },
        categoryName: { type: 'string' },
        price: { type: 'number', description: 'Selling price in INR.' },
        mrp: { type: 'number', description: 'MRP in INR.' },
        stock: { type: 'number', description: 'Initial stock (default 10).' },
        difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
        buildTime: { type: 'string' },
        shortDescription: { type: 'string' },
        description: { type: 'string' },
        inTheBox: { type: 'array', items: { type: 'string' } },
        specs: { type: 'object', description: 'Hardware specification key/value pairs.' },
        idealFor: { type: 'array', items: { type: 'string' } },
        faqs: {
          type: 'array',
          items: {
            type: 'object',
            properties: { question: { type: 'string' }, answer: { type: 'string' } },
          },
        },
        tags: { type: 'array', items: { type: 'string' } },
        modules: { type: 'array', items: { type: 'object' }, description: 'Digital Lab curriculum modules.' },
        wiringNotes: { type: 'array', items: { type: 'string' } },
        starterCode: { type: 'string' },
        testingInstructions: { type: 'string' },
        troubleshooting: { type: 'array', items: { type: 'object' } },
        vivaQuestions: { type: 'array', items: { type: 'object' } },
        safetyNotes: { type: 'array', items: { type: 'string' } },
      },
      required: ['name', 'price', 'shortDescription', 'description'],
    },
  },
  {
    name: 'draft_coupon',
    description: 'Tier 2 (Safe Draft): Saves a new coupon strictly as INACTIVE (active=false) for admin review.',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        discountType: { type: 'string', enum: ['percentage', 'fixed'] },
        discountValue: { type: 'number' },
        minOrderInr: { type: 'number' },
        maxDiscountInr: { type: 'number' },
        maxUses: { type: 'number' },
        expiresAt: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['code', 'discountType', 'discountValue'],
    },
  },
  {
    name: 'draft_faq_or_announcement',
    description: 'Tier 2 (Safe Draft): Creates a draft FAQ or inactive site announcement.',
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['faq', 'announcement'] },
        title: { type: 'string', description: 'Question (for FAQ) or headline (for announcement).' },
        content: { type: 'string', description: 'Answer or banner body text.' },
        category: { type: 'string' },
      },
      required: ['type', 'title', 'content'],
    },
  },

  // Tier 3 (Confirm-gated proposals)
  {
    name: 'propose_update_product_pricing_stock',
    description:
      'Tier 3 (Confirm-Gated): Proposes a live update to product price, MRP, stock, or status (draft/published/archived). Returns a signed approval card — does NOT mutate until admin clicks Confirm.',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string' },
        price: { type: 'number' },
        mrp: { type: 'number' },
        stock: { type: 'number' },
        status: { type: 'string', enum: ['published', 'draft', 'archived'] },
      },
      required: ['productIdOrSlug'],
    },
  },
  {
    name: 'propose_update_product_details',
    description:
      'Tier 3 (Confirm-Gated): Proposes updating product details (name, SEO slug, price, MRP, stock, status, shortDescription, description, specs, inTheBox, faqs, tags) with a Before -> After diff card.',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string', description: 'Product ID, SKU, slug, or issue # from catalog audit.' },
        name: { type: 'string' },
        slug: { type: 'string' },
        price: { type: 'number' },
        mrp: { type: 'number' },
        stock: { type: 'number' },
        status: { type: 'string', enum: ['published', 'draft', 'archived'] },
        shortDescription: { type: 'string' },
        description: { type: 'string' },
        specs: { type: 'object' },
        inTheBox: { type: 'array', items: { type: 'string' } },
        faqs: {
          type: 'array',
          items: {
            type: 'object',
            properties: { question: { type: 'string' }, answer: { type: 'string' } },
          },
        },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['productIdOrSlug'],
    },
  },
  {
    name: 'propose_unlink_part_from_lab',
    description:
      'Tier 3 (Confirm-Gated): Proposes removing accidental Digital Lab links (linkedProjectSlug/projectSlug/projectId = null) from a misconfigured Spare Part.',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string', description: 'Spare part ID, SKU, slug, or issue #.' },
      },
      required: ['productIdOrSlug'],
    },
  },
  {
    name: 'propose_bulk_update_stock_or_price',
    description:
      'Tier 3 (Confirm-Gated): Proposes batch updating stock, price, MRP, or status for up to 15 products with one Confirm & Apply card.',
    parameters: {
      type: 'object',
      properties: {
        updates: {
          type: 'array',
          description: 'Up to 15 product updates.',
          items: {
            type: 'object',
            properties: {
              productIdOrSlug: { type: 'string' },
              price: { type: 'number' },
              mrp: { type: 'number' },
              stock: { type: 'number' },
              status: { type: 'string', enum: ['published', 'draft', 'archived'] },
            },
            required: ['productIdOrSlug'],
          },
        },
      },
      required: ['updates'],
    },
  },
  {
    name: 'propose_sync_kits_to_labs',
    description:
      'Tier 3 (Confirm-Gated): Proposes syncing all product_type="kit" rows to public.projects Digital Labs. Returns an approval card.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'propose_toggle_coupon',
    description: 'Tier 3 (Confirm-Gated): Proposes activating or pausing an existing coupon.',
    parameters: {
      type: 'object',
      properties: {
        couponIdOrCode: { type: 'string' },
        active: { type: 'boolean' },
      },
      required: ['couponIdOrCode', 'active'],
    },
  },
  {
    name: 'propose_send_broadcast',
    description:
      'Tier 3 (Confirm-Gated): Proposes sending an in-app + FCM push notification broadcast to all users or a specific email.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        message: { type: 'string' },
        targetUrl: { type: 'string' },
        audience: { type: 'string', enum: ['all', 'specific_email'] },
        targetEmail: { type: 'string' },
      },
      required: ['title', 'message', 'audience'],
    },
  },
  {
    name: 'propose_update_order_tracking',
    description:
      'Tier 3 (Confirm-Gated): Proposes updating order fulfillment status, courier name, AWB number, and tracking URL.',
    parameters: {
      type: 'object',
      properties: {
        orderId: { type: 'string' },
        fulfillmentStatus: {
          type: 'string',
          enum: ['pending', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'],
        },
        courierName: { type: 'string' },
        awbNumber: { type: 'string' },
        trackingUrl: { type: 'string' },
      },
      required: ['orderId', 'fulfillmentStatus'],
    },
  },

  // Tier 4 (Hard-blocked)
  {
    name: 'explain_restricted_action',
    description:
      'Tier 4 (Blocked): Use whenever admin asks to approve/reject manual UTR payments, cancel/refund orders, or permanently delete products, projects, orders, certificates, or users.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string' },
        reason: { type: 'string' },
        targetAdminTab: {
          type: 'string',
          enum: ['dashboard', 'orders', 'catalog', 'projects', 'inventory', 'learning', 'coupons', 'content', 'categories', 'seo', 'notifications', 'feedback', 'certificates'],
        },
        entityId: { type: 'string' },
      },
      required: ['action', 'reason', 'targetAdminTab'],
    },
  },
];

export const TOOL_TIER_MAP: Record<string, ToolTier> = {
  analyze_store_metrics: 1,
  get_pending_ops_queue: 1,
  audit_catalog_health: 1,
  search_catalog: 1,
  search_orders: 1,
  analyze_feedback_and_reviews: 1,
  list_storefront_and_marketing: 1,
  draft_project_kit: 2,
  draft_spare_part: 2,
  bulk_draft_spare_parts: 2,
  draft_lab_curriculum: 2,
  draft_complete_kit_bundle: 2,
  draft_coupon: 2,
  draft_faq_or_announcement: 2,
  propose_update_product_pricing_stock: 3,
  propose_update_product_details: 3,
  propose_unlink_part_from_lab: 3,
  propose_bulk_update_stock_or_price: 3,
  propose_sync_kits_to_labs: 3,
  propose_toggle_coupon: 3,
  propose_send_broadcast: 3,
  propose_update_order_tracking: 3,
  explain_restricted_action: 4,
};

// =========================================================================
// Tool Execution Dispatcher
// =========================================================================

export async function executeAdminAgentTool(
  toolName: string,
  rawArgs: Record<string, any>,
  ctx: AgentToolContext
): Promise<ToolExecutionResult> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const tier = TOOL_TIER_MAP[toolName];
  if (!tier) {
    return { tier: 1, ok: false, summary: `Unknown tool: ${toolName}`, data: { error: 'Unknown tool.' } };
  }

  const { supabase } = ctx;

  try {
    // -------------------------------------------------------------------
    // TIER 1: READ & DEEP ANALYTICS
    // -------------------------------------------------------------------
    if (toolName === 'analyze_store_metrics') {
      const days = Math.min(365, Math.max(1, nonNegInt(args.days, 30, 365)));
      const nowMs = Date.now();
      const startMs = args.startDate ? Date.parse(String(args.startDate)) : nowMs - days * 86_400_000;
      const endMs = args.endDate ? Date.parse(String(args.endDate)) : nowMs + 86_400_000;

      const [orders, products] = await Promise.all([
        safeSelectTable(supabase, 'orders', '*', 500),
        safeSelectTable(supabase, 'products', '*', 500),
      ]);

      const prodTypeById = new Map<string, 'kit' | 'part'>();
      for (const p of products) {
        const type = resolveEffectiveProductType({ ...(p.data || {}), product_type: p.product_type });
        prodTypeById.set(String(p.id), type);
        if (p.slug) prodTypeById.set(String(p.slug), type);
      }

      let totalRevenueInr = 0;
      let paidOrders = 0;
      let pendingOrders = 0;
      let failedOrders = 0;
      let kitRevenueInr = 0;
      let kitUnits = 0;
      let partRevenueInr = 0;
      let partUnits = 0;
      let totalCouponDiscountInr = 0;
      let couponRedemptions = 0;
      let totalShippingFeesInr = 0;
      const skuTotals = new Map<string, { title: string; units: number; revenueInr: number; type: string }>();
      const dailyTrend = new Map<string, { revenueInr: number; orders: number }>();

      for (const o of orders) {
        const d = o?.data && typeof o.data === 'object' ? o.data : {};
        const createdMs = Date.parse(String(o.created_at || d.createdAt || ''));
        if (Number.isFinite(createdMs) && (createdMs < startMs || createdMs > endMs)) continue;

        const payStatus = String(o.payment_status || d.paymentStatus || '').toLowerCase();
        const total = posNum(o.total_amount ?? d.totalAmount ?? d.total, 0);

        if (payStatus === 'paid' || payStatus === 'succeeded' || payStatus === 'verified') {
          paidOrders += 1;
          totalRevenueInr += total;
          const discount = posNum(d.discountAmount ?? d.couponDiscount, 0);
          if (discount > 0) {
            totalCouponDiscountInr += discount;
            couponRedemptions += 1;
          }
          totalShippingFeesInr += posNum(d.shippingFee ?? d.shippingAmount, 0);

          const dayKey = Number.isFinite(createdMs)
            ? new Date(createdMs).toISOString().slice(0, 10)
            : 'unknown';
          const prevDay = dailyTrend.get(dayKey) || { revenueInr: 0, orders: 0 };
          dailyTrend.set(dayKey, { revenueInr: prevDay.revenueInr + total, orders: prevDay.orders + 1 });

          const items: any[] = Array.isArray(o.items) ? o.items : Array.isArray(d.items) ? d.items : [];
          for (const item of items) {
            const qty = Math.max(1, nonNegInt(item?.quantity, 1, 1000));
            const lineRev = posNum(item?.unitPrice ?? item?.price, 0) * qty;
            const itemId = String(item?.productId || item?.product_id || item?.itemId || item?.slug || '');
            const inferredType =
              String(item?.productType || item?.product_type || '').toLowerCase() === 'kit' ||
              String(item?.itemType || '').toLowerCase() === 'project' ||
              Boolean(item?.linkedProjectSlug) ||
              prodTypeById.get(itemId) === 'kit'
                ? 'kit'
                : 'part';

            if (inferredType === 'kit') {
              kitRevenueInr += lineRev;
              kitUnits += qty;
            } else {
              partRevenueInr += lineRev;
              partUnits += qty;
            }

            const skuKey = String(item?.sku || itemId || item?.title || item?.name || 'unknown');
            const prevSku = skuTotals.get(skuKey) || {
              title: String(item?.title || item?.name || skuKey),
              units: 0,
              revenueInr: 0,
              type: inferredType,
            };
            skuTotals.set(skuKey, {
              ...prevSku,
              units: prevSku.units + qty,
              revenueInr: prevSku.revenueInr + lineRev,
            });
          }
        } else if (payStatus === 'failed' || payStatus === 'rejected' || payStatus === 'cancelled') {
          failedOrders += 1;
        } else {
          pendingOrders += 1;
        }
      }

      const topSkus = Array.from(skuTotals.entries())
        .map(([sku, val]) => ({ sku, ...val }))
        .sort((a, b) => b.revenueInr - a.revenueInr)
        .slice(0, 8);

      const trend = Array.from(dailyTrend.entries())
        .map(([date, val]) => ({ date, ...val }))
        .sort((a, b) => a.date.localeCompare(b.date));

      const aovInr = paidOrders > 0 ? Math.round(totalRevenueInr / paidOrders) : 0;

      return {
        tier: 1,
        ok: true,
        summary: `₹${Math.round(totalRevenueInr).toLocaleString('en-IN')} revenue across ${paidOrders} paid orders (${days}d window).`,
        data: {
          windowDays: days,
          totalRevenueInr: Math.round(totalRevenueInr * 100) / 100,
          paidOrders,
          pendingOrders,
          failedOrders,
          aovInr,
          kitRevenueInr: Math.round(kitRevenueInr),
          kitUnits,
          partRevenueInr: Math.round(partRevenueInr),
          partUnits,
          couponRedemptions,
          totalCouponDiscountInr: Math.round(totalCouponDiscountInr),
          totalShippingFeesInr: Math.round(totalShippingFeesInr),
          topSkus,
          dailyTrend: trend.slice(-14),
        },
      };
    }

    if (toolName === 'get_pending_ops_queue') {
      const [upiManual, unmatchedCredits, orders, products, feedback] = await Promise.all([
        safeSelectTable(supabase, 'upi_sessions', '*', 200, true),
        safeSelectTable(supabase, 'unmatched_upi_credits', '*', 200, true),
        safeSelectTable(supabase, 'orders', '*', 300),
        safeSelectTable(supabase, 'products', '*', 500),
        safeSelectTable(supabase, 'feedback', '*', 200, true),
      ]);

      const pendingUtrs = upiManual.filter((sRow) => sRow?.status === 'manual_review');
      const unreconciledCredits = unmatchedCredits.filter((c) => c?.reconciled === false);

      const ordersToShip = orders.filter((o) => {
        const pay = String(o.payment_status || o.data?.paymentStatus || '').toLowerCase();
        const ful = String(o.fulfillment_status || o.data?.fulfillmentStatus || 'pending').toLowerCase();
        return (
          (pay === 'paid' || pay === 'verified') &&
          !['shipped', 'out_for_delivery', 'delivered', 'cancelled'].includes(ful)
        );
      });

      const outOfStock = products.filter((p) => Number(p.stock ?? p.data?.stock ?? 0) === 0);
      const lowStock = products.filter((p) => {
        const st = Number(p.stock ?? p.data?.stock ?? 0);
        return st > 0 && st <= 3;
      });

      const unreadInquiries = feedback.filter((f) => {
        const status = String(f?.data?.status || '').toLowerCase();
        return status === 'new' || status === 'unread' || (!f?.data?.adminReply && f?.data?.type === 'inquiry');
      });
      const pendingReviews = feedback.filter((f) => f?.is_approved === false || !f?.data?.adminReply);

      return {
        tier: 1,
        ok: true,
        summary: `Queue: ${pendingUtrs.length} pending UTRs, ${ordersToShip.length} orders to ship, ${lowStock.length} low-stock, ${outOfStock.length} out-of-stock.`,
        data: {
          pendingManualUtrs: {
            count: pendingUtrs.length,
            items: pendingUtrs.slice(0, 10).map((u) => ({
              sessionId: u.id,
              orderId: u.order_id,
              amountPaise: u.locked_amount_paise || u.amount_paise,
              utrNumber: u.submitted_utr || u.utr_number,
            })),
          },
          unmatchedUpiCredits: {
            count: unreconciledCredits.length,
            items: unreconciledCredits.slice(0, 10).map((c) => ({
              id: c.id,
              amountPaise: c.amount_paise,
              utrNumber: c.utr_number,
              sourceApp: c.source_app,
            })),
          },
          ordersToPackAndShip: {
            count: ordersToShip.length,
            items: ordersToShip.slice(0, 10).map((o) => ({
              id: o.id,
              orderNumber: o.order_number || o.id,
              totalAmount: o.total_amount ?? o.data?.totalAmount ?? 0,
              fulfillmentStatus: o.fulfillment_status || o.data?.fulfillmentStatus || 'pending',
              customerEmail: o.customer_email || o.data?.customerEmail || '',
            })),
          },
          lowStock: {
            count: lowStock.length,
            items: lowStock.slice(0, 15).map((p) => ({
              id: p.id,
              name: p.name || p.data?.name,
              sku: p.data?.sku || '',
              stock: Number(p.stock ?? p.data?.stock ?? 0),
              type: resolveEffectiveProductType({ ...(p.data || {}), product_type: p.product_type }),
            })),
          },
          outOfStock: {
            count: outOfStock.length,
            items: outOfStock.slice(0, 15).map((p) => ({
              id: p.id,
              name: p.name || p.data?.name,
              sku: p.data?.sku || '',
              type: resolveEffectiveProductType({ ...(p.data || {}), product_type: p.product_type }),
            })),
          },
          unreadInquiriesCount: unreadInquiries.length,
          pendingOrUnrepliedReviewsCount: pendingReviews.length,
        },
      };
    }

    if (toolName === 'audit_catalog_health') {
      const [products, projects] = await Promise.all([
        safeSelectTable(supabase, 'products', '*', 500),
        safeSelectTable(supabase, 'projects', '*', 500),
      ]);

      const projById = new Map<string, any>();
      const projBySlug = new Map<string, any>();
      const projByProductId = new Map<string, any>();
      for (const proj of projects) {
        if (proj?.id) projById.set(String(proj.id), proj);
        if (proj?.slug) projBySlug.set(String(proj.slug).toLowerCase(), proj);
        if (proj?.data?.productId) projByProductId.set(String(proj.data.productId), proj);
      }

      const missingImages: any[] = [];
      const uuidSlugs: any[] = [];
      const unsyncedKits: any[] = [];
      const emptyLabKits: any[] = [];
      const partsWithLinkedSlug: any[] = [];
      const invalidMargins: any[] = [];
      const missingContent: any[] = [];
      const lowOrZeroStock: any[] = [];
      const drafts: any[] = [];
      const issues: CatalogIssueItem[] = [];

      let totalKits = 0;
      let totalParts = 0;

      const pushIssue = (entry: Omit<CatalogIssueItem, 'index'>) => {
        issues.push({ index: issues.length + 1, ...entry });
      };

      for (const row of products) {
        const doc = rowToDocument(row);
        const type = resolveEffectiveProductType({ ...doc, product_type: row.product_type });
        if (type === 'kit') totalKits += 1;
        else totalParts += 1;

        const name = String(doc.name || row.name || row.id || 'Untitled Item');
        const sku = String(doc.sku || '');
        const slug = String(doc.slug || row.slug || '');
        const stock = Number(row.stock ?? doc.stock ?? 0);
        const status = String(row.status || doc.status || 'draft');
        const ref = { id: row.id, name, sku, slug, type, stock, status };

        if (status === 'draft') drafts.push(ref);

        const images: string[] = Array.isArray(doc.images)
          ? doc.images.filter(Boolean)
          : doc.thumbnail
            ? [doc.thumbnail]
            : [];
        if (images.length === 0) {
          missingImages.push(ref);
          pushIssue({
            id: `${row.id}:MISSING_IMAGES`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'MISSING_IMAGES',
            severity: status === 'published' ? 'high' : 'medium',
            detail: '0 product photos attached — upload real daylight WebP photos via catalog-media.',
            fixableAction: null,
            fixPrompt: `Give me the catalog-media photo checklist and alt-text suggestions for "${name}" (ID: ${row.id}, SKU: ${sku || 'N/A'}).`,
          });
        }

        if (!slug || isUuidString(slug)) {
          uuidSlugs.push(ref);
          const suggestedSlug = slugifyTitle(name);
          pushIssue({
            id: `${row.id}:UUID_OR_BAD_SLUG`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'UUID_OR_BAD_SLUG',
            severity: 'high',
            detail: `Slug "${slug || '(empty)'}" is missing or a UUID. Recommended: "${suggestedSlug}".`,
            fixableAction: 'propose_update_product_details',
            fixPrompt: `Use propose_update_product_details to update the SEO slug of "${name}" (ID: ${row.id}) to "${suggestedSlug}".`,
          });
        }

        const price = posNum(row.price ?? doc.price, 0);
        const mrp = posNum(doc.compareAtPrice ?? doc.mrp, 0);
        if (mrp > 0 && price > mrp) {
          invalidMargins.push({ ...ref, price, mrp, issue: 'price > mrp' });
          pushIssue({
            id: `${row.id}:INVALID_MARGIN`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'INVALID_MARGIN',
            severity: 'high',
            detail: `Selling price ₹${price} exceeds MRP ₹${mrp}.`,
            fixableAction: 'propose_update_product_details',
            fixPrompt: `Propose fixing the MRP of "${name}" (ID: ${row.id}) so MRP is higher than selling price ₹${price}.`,
          });
        } else if (mrp === 0) {
          invalidMargins.push({ ...ref, price, mrp, issue: 'missing mrp' });
          const suggestedMrp = price > 0 ? Math.round(price * 1.25) : 0;
          pushIssue({
            id: `${row.id}:INVALID_MARGIN`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'INVALID_MARGIN',
            severity: 'low',
            detail: `Missing MRP (compare-at price). Selling price is ₹${price}.`,
            fixableAction: 'propose_update_product_details',
            fixPrompt: `Use propose_update_product_details on "${name}" (ID: ${row.id}) to set MRP to ₹${suggestedMrp || price + 150}.`,
          });
        }

        const descLen = String(doc.description || '').trim().length;
        const specsCount = Array.isArray(doc.specs) ? doc.specs.length : 0;
        if (descLen < 60 || specsCount === 0) {
          missingContent.push({ ...ref, descLen, specsCount });
          pushIssue({
            id: `${row.id}:THIN_DESCRIPTION`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'THIN_DESCRIPTION',
            severity: 'medium',
            detail: `Thin SEO copy (${descLen} chars description, ${specsCount} hardware specs).`,
            fixableAction: 'propose_update_product_details',
            fixPrompt: `Use propose_update_product_details to enrich shortDescription, description, specs, FAQs, and tags for "${name}" (ID: ${row.id}, SKU: ${sku || 'N/A'}).`,
          });
        }

        if (stock <= 3) {
          lowOrZeroStock.push({ ...ref, stock });
          pushIssue({
            id: `${row.id}:LOW_OR_ZERO_STOCK`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'LOW_OR_ZERO_STOCK',
            severity: stock === 0 ? 'high' : 'medium',
            detail: stock === 0 ? 'Out of stock (0 units).' : `Low stock (${stock} units remaining).`,
            fixableAction: 'propose_update_product_details',
            fixPrompt: `Use propose_update_product_details to restock "${name}" (ID: ${row.id}) from ${stock} to 15 units.`,
          });
        }

        if (type === 'kit') {
          const slugKey = String(doc.linkedProjectSlug || doc.projectSlug || slug || '').toLowerCase();
          const proj =
            (doc.projectId ? projById.get(String(doc.projectId)) : undefined) ||
            projByProductId.get(String(row.id)) ||
            (slugKey ? projBySlug.get(slugKey) : undefined);

          if (!proj) {
            unsyncedKits.push(ref);
            pushIssue({
              id: `${row.id}:KIT_MISSING_LAB_SYNC`,
              productId: String(row.id),
              name,
              sku,
              slug,
              productType: 'kit',
              issueCode: 'KIT_MISSING_LAB_SYNC',
              severity: 'high',
              detail: 'Project Kit is missing a synced Digital Lab entry in public.projects.',
              fixableAction: 'propose_sync_kits_to_labs',
              fixPrompt: `Propose syncing all Project Kits to Digital Labs using propose_sync_kits_to_labs.`,
            });
          } else {
            const mods = Array.isArray(proj?.data?.modules) ? proj.data.modules : [];
            if (mods.length === 0) {
              emptyLabKits.push({ ...ref, projectId: proj.id });
              pushIssue({
                id: `${row.id}:KIT_EMPTY_CURRICULUM`,
                productId: String(row.id),
                name,
                sku,
                slug,
                productType: 'kit',
                issueCode: 'KIT_EMPTY_CURRICULUM',
                severity: 'medium',
                detail: 'Synced Digital Lab has 0 curriculum modules.',
                fixableAction: 'draft_lab_curriculum',
                fixPrompt: `Use draft_lab_curriculum to draft step-by-step modules, wiring notes, and starter code for "${name}" (ID: ${row.id}).`,
              });
            }
          }
        } else if (doc.linkedProjectSlug || doc.projectSlug || doc.projectId) {
          partsWithLinkedSlug.push({
            ...ref,
            linkedProjectSlug: doc.linkedProjectSlug || doc.projectSlug,
          });
          pushIssue({
            id: `${row.id}:PART_LINKED_TO_LAB`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: 'part',
            issueCode: 'PART_LINKED_TO_LAB',
            severity: 'high',
            detail: `Spare Part accidentally linked to lab "${doc.linkedProjectSlug || doc.projectSlug || doc.projectId}".`,
            fixableAction: 'propose_unlink_part_from_lab',
            fixPrompt: `Use propose_unlink_part_from_lab to clear the Digital Lab link on Spare Part "${name}" (ID: ${row.id}).`,
          });
        }

        if (status === 'draft') {
          pushIssue({
            id: `${row.id}:DRAFT_READY_CHECK`,
            productId: String(row.id),
            name,
            sku,
            slug,
            productType: type,
            issueCode: 'DRAFT_READY_CHECK',
            severity: 'low',
            detail: `Item is currently in DRAFT (${images.length} photo(s), stock ${stock}).`,
            fixableAction: null,
            fixPrompt: `Check readiness of draft "${name}" (ID: ${row.id}) and suggest what is needed before publishing.`,
          });
        }
      }

      const catalogSummaryItems = products.slice(0, 50).map((row) => {
        const doc = rowToDocument(row);
        const type = resolveEffectiveProductType({ ...doc, product_type: row.product_type });
        return {
          id: String(row.id),
          name: String(doc.name || row.name || ''),
          sku: String(doc.sku || ''),
          slug: String(doc.slug || row.slug || ''),
          productType: type,
          status: String(row.status || doc.status || 'draft'),
          price: posNum(row.price ?? doc.price, 0),
          mrp: posNum(doc.compareAtPrice ?? doc.mrp, 0) || null,
          stock: Number(row.stock ?? doc.stock ?? 0),
        };
      });

      const actionableCount = issues.filter((i) => i.issueCode !== 'DRAFT_READY_CHECK').length;

      return {
        tier: 1,
        ok: true,
        summary: `Audited ${products.length} products (${totalKits} kits, ${totalParts} parts) & ${projects.length} projects: ${actionableCount} issue(s) found.`,
        data: {
          totalProducts: products.length,
          totalKits,
          totalParts,
          totalProjects: projects.length,
          totals: {
            products: products.length,
            kits: totalKits,
            parts: totalParts,
            projects: projects.length,
            drafts: drafts.length,
          },
          issues,
          catalogItems: catalogSummaryItems,
          missingImages,
          uuidSlugs,
          unsyncedKits,
          emptyLabKits,
          partsWithLinkedSlug,
          invalidMargins,
          missingContent,
          lowOrZeroStock,
          drafts,
        },
      };
    }

    if (toolName === 'search_catalog') {
      const [products, projects] = await Promise.all([
        safeSelectTable(supabase, 'products', '*', 500),
        safeSelectTable(supabase, 'projects', '*', 500),
      ]);
      const modCountByProdId = new Map<string, number>();
      const modCountBySlug = new Map<string, number>();
      for (const proj of projects) {
        const count = Array.isArray(proj?.data?.modules) ? proj.data.modules.length : 0;
        if (proj?.data?.productId) modCountByProdId.set(String(proj.data.productId), count);
        if (proj?.slug) modCountBySlug.set(String(proj.slug).toLowerCase(), count);
      }

      const q = s(args.query, 120).toLowerCase();
      const typeFilter = s(args.productType || 'all', 20).toLowerCase();
      const statusFilter = s(args.status || 'all', 20).toLowerCase();
      const hasMaxStock = args.maxStock !== undefined && Number.isFinite(Number(args.maxStock));
      const maxStock = hasMaxStock ? Number(args.maxStock) : Infinity;

      const results = products
        .map((row) => {
          const doc = rowToDocument(row);
          const type = resolveEffectiveProductType({ ...doc, product_type: row.product_type });
          const stock = Number(row.stock ?? doc.stock ?? 0);
          const images = Array.isArray(doc.images) ? doc.images.filter(Boolean) : doc.thumbnail ? [doc.thumbnail] : [];
          const modCount =
            modCountByProdId.get(String(row.id)) ??
            modCountBySlug.get(String(doc.linkedProjectSlug || doc.slug || '').toLowerCase()) ??
            0;
          return {
            id: row.id,
            name: doc.name || row.name,
            sku: doc.sku || '',
            slug: doc.slug || '',
            productType: type,
            status: row.status || doc.status || 'draft',
            category: doc.categoryName || doc.category || '',
            price: Number(row.price ?? doc.price ?? 0),
            mrp: doc.compareAtPrice ?? doc.mrp ?? null,
            stock,
            imageCount: images.length,
            labModuleCount: type === 'kit' ? modCount : 0,
            linkedProjectSlug: type === 'kit' ? doc.linkedProjectSlug || null : null,
          };
        })
        .filter((item) => {
          if (typeFilter !== 'all' && item.productType !== typeFilter) return false;
          if (statusFilter !== 'all' && item.status !== statusFilter) return false;
          if (hasMaxStock && item.stock > maxStock) return false;
          if (q) {
            const hay = `${item.name} ${item.sku} ${item.slug} ${item.category}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .slice(0, 50);

      return {
        tier: 1,
        ok: true,
        summary: `Found ${results.length} catalog item(s).`,
        data: { count: results.length, items: results },
      };
    }

    if (toolName === 'search_orders') {
      const orders = await safeSelectTable(supabase, 'orders', '*', 300);
      const q = s(args.query, 120).toLowerCase();
      const statusFilter = s(args.status, 40).toLowerCase();
      const payFilter = s(args.paymentStatus, 40).toLowerCase();
      const limit = Math.min(50, Math.max(1, nonNegInt(args.limit, 20, 50)));

      const mapped = orders
        .map((o) => {
          const d = o?.data && typeof o.data === 'object' ? o.data : {};
          const items = Array.isArray(o.items) ? o.items : Array.isArray(d.items) ? d.items : [];
          return {
            id: o.id,
            orderNumber: o.order_number || d.orderNumber || o.id,
            customerEmail: o.customer_email || d.customerEmail || '',
            customerName: d.shippingAddress?.fullName || d.customerName || '',
            paymentStatus: o.payment_status || d.paymentStatus || 'pending',
            fulfillmentStatus: o.fulfillment_status || d.fulfillmentStatus || 'pending',
            totalAmount: Number(o.total_amount ?? d.totalAmount ?? 0),
            utrNumber: d.utrNumber || d.manualUtr || null,
            courierName: d.courierName || null,
            awbNumber: d.trackingId || d.awbNumber || null,
            trackingUrl: d.trackingUrl || null,
            hasDigitalLab: orderHasDigitalLab({ items }),
            itemCount: items.reduce((acc: number, it: any) => acc + Math.max(1, Number(it?.quantity || 1)), 0),
            createdAt: o.created_at || d.createdAt || '',
          };
        })
        .filter((o) => {
          if (statusFilter && o.fulfillmentStatus.toLowerCase() !== statusFilter) return false;
          if (payFilter && o.paymentStatus.toLowerCase() !== payFilter) return false;
          if (q) {
            const hay = `${o.id} ${o.orderNumber} ${o.customerEmail} ${o.customerName} ${o.utrNumber || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, limit);

      return {
        tier: 1,
        ok: true,
        summary: `Returned ${mapped.length} order(s).`,
        data: { count: mapped.length, orders: mapped },
      };
    }

    if (toolName === 'analyze_feedback_and_reviews') {
      const limit = Math.min(150, Math.max(1, nonNegInt(args.limit, 50, 150)));
      const [feedbackRows, reviewRows] = await Promise.all([
        safeSelectTable(supabase, 'feedback', '*', limit, true),
        safeSelectTable(supabase, 'product_reviews', '*', limit, true),
      ]);
      const combined = [...feedbackRows, ...reviewRows];
      let ratingSum = 0;
      let ratingCount = 0;
      let repliedCount = 0;
      let lowRatingCount = 0;

      const items = combined.map((r) => {
        const d = r?.data || {};
        const rating = Number(r?.rating ?? d.rating);
        if (Number.isFinite(rating) && rating > 0) {
          ratingSum += rating;
          ratingCount += 1;
          if (rating <= 3) lowRatingCount += 1;
        }
        if (d.adminReply || r?.admin_reply) repliedCount += 1;
        return {
          id: r.id,
          name: r?.customer_name || d.name || 'Customer',
          rating: Number.isFinite(rating) ? rating : null,
          comment: s(r?.comment || d.comment || d.message || d.feedback, 300),
          productTitle: d.productTitle || d.projectTitle || r?.product_id || null,
          hasReply: Boolean(d.adminReply || r?.admin_reply),
          isApproved: r.is_approved !== false,
          createdAt: r.created_at || d.createdAt || '',
        };
      });

      return {
        tier: 1,
        ok: true,
        summary: `Analyzed ${items.length} feedback/review entries (avg rating ${ratingCount ? (ratingSum / ratingCount).toFixed(2) : 'N/A'}, ${lowRatingCount} ≤3★).`,
        data: {
          count: items.length,
          averageRating: ratingCount ? Number((ratingSum / ratingCount).toFixed(2)) : null,
          lowRatingCount,
          repliedCount,
          unrepliedCount: items.length - repliedCount,
          items: items.slice(0, 25),
        },
      };
    }

    if (toolName === 'list_storefront_and_marketing') {
      const [coupons, banners, announcements, faqs, notifications] = await Promise.all([
        safeSelectTable(supabase, 'coupons', '*', 100, true),
        safeSelectTable(supabase, 'hero_banners', '*', 50, true),
        safeSelectTable(supabase, 'announcements', '*', 50, true),
        safeSelectTable(supabase, 'faqs', '*', 100, true),
        safeSelectTable(supabase, 'user_notifications', 'id,type,title,body,action_url,created_at', 20, true),
      ]);

      return {
        tier: 1,
        ok: true,
        summary: `${coupons.length} coupons, ${banners.length} banners, ${announcements.length} announcements, ${faqs.length} FAQs.`,
        data: {
          coupons: coupons.map((c) => ({
            id: c.id,
            code: c.code || c.data?.code,
            active: Boolean(c.is_active ?? c.data?.isActive),
            usedCount: Number(c.used_count ?? c.data?.usedCount ?? 0),
            discountType: c.data?.discountType || 'fixed',
            discountValue: c.data?.discountValue || 0,
            minOrderAmount: c.data?.minOrderAmount || 0,
          })),
          banners: banners.map((b) => ({
            id: b.id,
            title: b.data?.title || b.data?.headline || 'Banner',
            active: Boolean(b.is_active ?? b.data?.isActive),
          })),
          announcements: announcements.map((a) => ({
            id: a.id,
            title: a.data?.title || a.data?.text || 'Announcement',
            active: Boolean(a.active ?? a.data?.active),
          })),
          faqsCount: faqs.length,
          recentNotifications: notifications.slice(0, 10),
        },
      };
    }

    // -------------------------------------------------------------------
    // TIER 2: SAFE DRAFT CREATION (ALWAYS draft / inactive)
    // -------------------------------------------------------------------
    if (toolName === 'draft_project_kit') {
      const name = s(args.name, 160);
      if (!name) return { tier: 2, ok: false, summary: 'Kit name is required.', data: { error: 'Kit name is required.' } };

      const price = posNum(args.price, 0, 500_000);
      const mrp = args.mrp !== undefined ? posNum(args.mrp, price, 500_000) : Math.round(price * 1.25);
      const stock = nonNegInt(args.stock, 10, 10_000);
      const slug = await ensureUniqueProductSlug(supabase, name);
      const sku = await nextSequentialSku(supabase, 'CL-KIT');
      const productId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const inTheBox = sanitizeStringArray(args.inTheBox, 40, 200);
      const specs = sanitizeSpecs(args.specs);
      const idealFor = sanitizeStringArray(args.idealFor, 10, 120);
      const faqs = sanitizeFaqs(args.faqs);
      const tags = sanitizeStringArray(args.tags, 15, 60);

      const docData: Record<string, any> = {
        id: productId,
        name,
        slug,
        sku,
        categoryName: s(args.categoryName, 80) || 'Project Kits',
        category: s(args.categoryName, 80) || 'Project Kits',
        price,
        compareAtPrice: mrp,
        mrp,
        stock,
        difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(String(args.difficulty))
          ? args.difficulty
          : 'Beginner',
        estimatedBuildTime: s(args.buildTime, 60) || '2 - 3 Hours',
        shortDescription: s(args.shortDescription, 320),
        description: s(args.description, 4000),
        includedItems: inTheBox,
        specs,
        idealFor,
        faqs,
        tags,
        images: [],
        thumbnail: '',
        status: 'draft',
        productType: 'kit',
        product_type: 'kit',
        linkedProjectSlug: slug,
        projectSlug: slug,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const cols = STORE_POLICIES.products.toColumns!(productId, docData);
      const { data: inserted, error } = await supabase
        .from('products')
        .insert({ id: productId, ...cols })
        .select('*')
        .single();
      if (error) throw error;

      let projectId: string | null = null;
      const warnings = ['Draft has 0 photos — upload a real daylight kit photo via catalog-media before publishing.'];
      try {
        const syncRes = await syncProductKitToProject(supabase, inserted);
        projectId = syncRes?.projectId || null;
      } catch (syncErr: any) {
        warnings.push(`Lab sync warning: ${syncErr?.message || 'Run Sync Kits → Labs.'}`);
      }
      ctx.onInvalidateSeoCache?.();

      const card: DraftArtifactCard = {
        entityType: 'kit',
        id: productId,
        slug,
        title: name,
        sku,
        price,
        mrp,
        status: 'draft',
        editorTab: 'projects',
        entityId: projectId || productId,
        warnings,
        meta: { projectId, inTheBoxCount: inTheBox.length, includeLabOutline: Boolean(args.includeLabOutline) },
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Drafted Project Kit "${name}" (${sku}, ₹${price}, status=draft) and synced Digital Lab draft.`,
        data: { draft: card },
      };
    }

    if (toolName === 'draft_spare_part' || toolName === 'bulk_draft_spare_parts') {
      const itemsToCreate: any[] =
        toolName === 'bulk_draft_spare_parts'
          ? (Array.isArray(args.items) ? args.items.slice(0, 10) : [])
          : [args];

      if (itemsToCreate.length === 0) {
        return { tier: 2, ok: false, summary: 'No spare part items provided.', data: { error: 'items required.' } };
      }

      const drafts: DraftArtifactCard[] = [];
      for (const rawItem of itemsToCreate) {
        const name = s(rawItem?.name, 160);
        if (!name) continue;
        const price = posNum(rawItem.price, 0, 200_000);
        const mrp = rawItem.mrp !== undefined ? posNum(rawItem.mrp, price, 200_000) : Math.round(price * 1.25);
        const stock = nonNegInt(rawItem.stock, 20, 50_000);
        const slug = await ensureUniqueProductSlug(supabase, name);
        const sku = s(rawItem.sku, 40) || (await nextSequentialSku(supabase, 'CL-PRT'));
        const productId = crypto.randomUUID();
        const nowIso = new Date().toISOString();

        const docData: Record<string, any> = {
          id: productId,
          name,
          slug,
          sku,
          categoryName: s(rawItem.categoryName, 80) || 'Spare Parts & Sensors',
          category: s(rawItem.categoryName, 80) || 'Spare Parts & Sensors',
          price,
          compareAtPrice: mrp,
          mrp,
          stock,
          shortDescription: s(rawItem.shortDescription, 320),
          description: s(rawItem.description, 3000),
          specs: sanitizeSpecs(rawItem.specs),
          tags: sanitizeStringArray(rawItem.tags, 15, 60),
          images: [],
          thumbnail: '',
          status: 'draft',
          productType: 'part',
          product_type: 'part',
          linkedProjectSlug: null,
          projectSlug: null,
          projectId: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const cols = STORE_POLICIES.products.toColumns!(productId, docData);
        const { error } = await supabase.from('products').insert({ id: productId, ...cols });
        if (error) throw error;

        const card: DraftArtifactCard = {
          entityType: 'part',
          id: productId,
          slug,
          title: name,
          sku,
          price,
          mrp,
          status: 'draft',
          editorTab: 'products',
          entityId: productId,
          warnings: ['Draft has 0 photos — upload a real daylight product photo before publishing.'],
        };
        drafts.push(card);
        ctx.createdDrafts.push(card);
      }

      ctx.onInvalidateSeoCache?.();
      return {
        tier: 2,
        ok: true,
        summary: `Drafted ${drafts.length} Spare Part(s) strictly as draft with linkedProjectSlug=null.`,
        data: { count: drafts.length, drafts },
      };
    }

    if (toolName === 'draft_lab_curriculum') {
      const target = await findProductByIdOrSlug(supabase, args.productIdOrSlug, ctx.lastToolContext);
      if (!target) {
        return { tier: 2, ok: false, summary: `Product "${args.productIdOrSlug}" not found.`, data: { error: 'Not found' } };
      }
      const pType = resolveEffectiveProductType({ ...(target.data || {}), product_type: target.product_type });
      if (pType !== 'kit') {
        return {
          tier: 2,
          ok: false,
          summary: `Blocked: "${target.name}" is a Spare Part (product_type='part') and cannot have a Digital Lab.`,
          data: { error: 'Spare parts never unlock Digital Labs.' },
        };
      }

      const syncRes = await syncProductKitToProject(supabase, target);
      if (!syncRes?.projectId) {
        return { tier: 2, ok: false, summary: 'Could not resolve linked project row.', data: { error: 'Sync failed' } };
      }

      const { data: projRow, error: projErr } = await supabase
        .from('projects')
        .select('*')
        .eq('id', syncRes.projectId)
        .maybeSingle();
      if (projErr || !projRow) throw projErr || new Error('Linked project missing.');

      const existingData = projRow.data && typeof projRow.data === 'object' ? { ...projRow.data } : {};
      const newModules = Array.isArray(args.modules)
        ? args.modules.slice(0, 20).map((m: any, i: number) => ({
            id: s(m?.id, 60) || makeShortId('mod'),
            title: s(m?.title, 180) || `Module ${i + 1}`,
            description: s(m?.description, 600),
            content: s(m?.content, 5000),
            type: s(m?.type, 40) || 'guide',
            order: Number.isFinite(Number(m?.order)) ? Number(m.order) : i + 1,
            published: false,
            needsBenchVerification: true,
          }))
        : [];

      const existingModules = Array.isArray(existingData.modules) ? existingData.modules : [];
      const mergedData = {
        ...existingData,
        modules: newModules.length > 0 ? newModules : existingModules,
        wiringNotes: args.wiringNotes ? sanitizeStringArray(args.wiringNotes, 40, 300) : existingData.wiringNotes,
        code: args.starterCode ? s(args.starterCode, 12_000) : existingData.code,
        testingInstructions: args.testingInstructions
          ? s(args.testingInstructions, 3000)
          : existingData.testingInstructions,
        troubleshooting: Array.isArray(args.troubleshooting)
          ? args.troubleshooting.slice(0, 20)
          : existingData.troubleshooting,
        vivaQuestions: Array.isArray(args.vivaQuestions)
          ? args.vivaQuestions.slice(0, 25)
          : existingData.vivaQuestions,
        safetyNotes: args.safetyNotes ? sanitizeStringArray(args.safetyNotes, 20, 300) : existingData.safetyNotes,
        needsBenchVerification: true,
        updatedAt: new Date().toISOString(),
      };

      const { error: updErr } = await supabase
        .from('projects')
        .update({ data: mergedData })
        .eq('id', syncRes.projectId);
      if (updErr) throw updErr;
      ctx.onInvalidateSeoCache?.();

      const card: DraftArtifactCard = {
        entityType: 'lab_curriculum',
        id: syncRes.projectId,
        slug: syncRes.slug,
        title: `${target.name || target.data?.name} — Lab Curriculum (${newModules.length} modules)`,
        status: 'draft',
        editorTab: 'learning',
        entityId: syncRes.projectId,
        warnings: [
          'needsBenchVerification: Always bench-test wiring pinouts, ESP32 3.3V vs Arduino 5V logic, and starter code before publishing modules.',
        ],
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Saved ${newModules.length} draft Digital Lab module(s) for "${target.name}" with needsBenchVerification=true.`,
        data: { draft: card },
      };
    }

    if (toolName === 'draft_complete_kit_bundle') {
      const name = s(args.name, 160);
      if (!name) {
        return { tier: 2, ok: false, summary: 'Kit name is required.', data: { error: 'Kit name is required.' } };
      }

      const price = posNum(args.price, 0, 500_000);
      const mrp = args.mrp !== undefined ? posNum(args.mrp, price, 500_000) : Math.round(price * 1.25);
      const stock = nonNegInt(args.stock, 10, 10_000);
      const slug = await ensureUniqueProductSlug(supabase, name);
      const sku = await nextSequentialSku(supabase, 'CL-KIT');
      const productId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const inTheBox = sanitizeStringArray(args.inTheBox, 40, 200);
      const specs = sanitizeSpecs(args.specs);
      const idealFor = sanitizeStringArray(args.idealFor, 10, 120);
      const faqs = sanitizeFaqs(args.faqs);
      const tags = sanitizeStringArray(args.tags, 15, 60);

      const docData: Record<string, any> = {
        id: productId,
        name,
        slug,
        sku,
        categoryName: s(args.categoryName, 80) || 'Project Kits',
        category: s(args.categoryName, 80) || 'Project Kits',
        price,
        compareAtPrice: mrp,
        mrp,
        stock,
        difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(String(args.difficulty))
          ? args.difficulty
          : 'Beginner',
        estimatedBuildTime: s(args.buildTime, 60) || '2 - 3 Hours',
        shortDescription: s(args.shortDescription, 320),
        description: s(args.description, 4000),
        includedItems: inTheBox,
        specs,
        idealFor,
        faqs,
        tags,
        images: [],
        thumbnail: '',
        status: 'draft',
        productType: 'kit',
        product_type: 'kit',
        linkedProjectSlug: slug,
        projectSlug: slug,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const cols = STORE_POLICIES.products.toColumns!(productId, docData);
      const { data: inserted, error } = await supabase
        .from('products')
        .insert({ id: productId, ...cols })
        .select('*')
        .single();
      if (error) throw error;

      const syncRes = await syncProductKitToProject(supabase, inserted);
      const projectId = syncRes?.projectId || null;

      const rawModules = Array.isArray(args.modules) ? args.modules : [];
      const labModules = (
        rawModules.length > 0
          ? rawModules.slice(0, 20)
          : [
              {
                title: '1. Components & Pinout Safety',
                description: 'Verify logic voltage levels and inspect included components.',
                content: 'Check microcontroller logic voltage (ESP32 3.3V vs Arduino Uno/Nano 5V) before powering.',
                type: 'guide',
              },
              {
                title: '2. Wiring & Breadboard Assembly',
                description: 'Connect sensors and actuators step-by-step.',
                content: 'Wire VCC, GND, and signal pins cleanly with power disconnected.',
                type: 'wiring',
              },
              {
                title: '3. Firmware Upload & Bench Test',
                description: 'Flash starter code and verify readings over Serial Monitor.',
                content: 'Select board/COM port, upload firmware, and test threshold behavior.',
                type: 'code',
              },
            ]
      ).map((m: any, i: number) => ({
        id: s(m?.id, 60) || makeShortId('mod'),
        title: s(m?.title, 180) || `Module ${i + 1}`,
        description: s(m?.description, 600),
        content: s(m?.content, 5000),
        type: s(m?.type, 40) || 'guide',
        order: Number.isFinite(Number(m?.order)) ? Number(m.order) : i + 1,
        published: false,
        needsBenchVerification: true,
      }));

      const rawWiring = sanitizeStringArray(args.wiringNotes, 40, 300);
      const hasVoltageSafety = rawWiring.some((line) => /3\.3v|5v/i.test(line));
      const wiringNotes = hasVoltageSafety
        ? rawWiring
        : [
            ...rawWiring,
            'Verify microcontroller logic voltage (ESP32 uses 3.3V logic vs Arduino Uno/Nano 5V logic) — never feed 5V signals directly into ESP32 GPIOs.',
          ];

      const rawSafety = sanitizeStringArray(args.safetyNotes, 20, 300);
      const safetyNotes =
        rawSafety.length > 0
          ? rawSafety
          : ['Always disconnect USB/battery power before changing breadboard jumper wires.'];

      if (projectId) {
        const { data: projRow } = await supabase
          .from('projects')
          .select('*')
          .eq('id', projectId)
          .maybeSingle();
        if (projRow) {
          const mergedData = {
            ...(projRow.data || {}),
            published: false,
            status: 'draft',
            modules: labModules,
            wiringNotes,
            code: s(args.starterCode, 12_000) || (projRow.data?.code || ''),
            testingInstructions: s(args.testingInstructions, 3000) || (projRow.data?.testingInstructions || ''),
            troubleshooting: Array.isArray(args.troubleshooting) ? args.troubleshooting.slice(0, 20) : [],
            vivaQuestions: Array.isArray(args.vivaQuestions) ? args.vivaQuestions.slice(0, 25) : [],
            safetyNotes,
            needsBenchVerification: true,
            updatedAt: nowIso,
          };
          const { error: updProjErr } = await supabase
            .from('projects')
            .update({ data: mergedData })
            .eq('id', projectId);
          if (updProjErr) throw updProjErr;
        }
      }

      ctx.onInvalidateSeoCache?.();

      const warnings = [
        'Draft has 0 photos — upload a real daylight kit photo via catalog-media before publishing.',
        'needsBenchVerification: Always bench-test wiring pinouts, ESP32 3.3V vs Arduino 5V logic, and starter code before publishing.',
      ];

      const card: DraftArtifactCard = {
        entityType: 'kit',
        id: productId,
        slug,
        title: `${name} (+ ${labModules.length} Lab Modules)`,
        sku,
        price,
        mrp,
        status: 'draft',
        editorTab: 'projects',
        entityId: projectId || productId,
        warnings,
        meta: {
          projectId,
          moduleCount: labModules.length,
          needsBenchVerification: true,
        },
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Drafted complete Project Kit "${name}" (${sku}, ₹${price}, status=draft) + synced Digital Lab with ${labModules.length} modules (needsBenchVerification=true).`,
        data: { draft: card },
      };
    }

    if (toolName === 'draft_coupon') {
      const code = s(args.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code || code.length < 3) {
        return { tier: 2, ok: false, summary: 'Coupon code must be at least 3 alphanumeric chars.', data: { error: 'Invalid code' } };
      }
      const discountType = args.discountType === 'percentage' ? 'percentage' : 'fixed';
      const discountValue =
        discountType === 'percentage'
          ? Math.min(90, Math.max(1, posNum(args.discountValue, 10, 90)))
          : Math.min(50_000, Math.max(1, posNum(args.discountValue, 50, 50_000)));
      const couponId = makeShortId('cpn');
      const nowIso = new Date().toISOString();

      const docData = {
        id: couponId,
        code,
        discountType,
        discountValue,
        minOrderAmount: posNum(args.minOrderInr, 0, 500_000),
        maxDiscount: args.maxDiscountInr ? posNum(args.maxDiscountInr, 0, 50_000) : undefined,
        usageLimit: args.maxUses ? nonNegInt(args.maxUses, 100, 100_000) : undefined,
        expiryDate: args.expiresAt ? s(args.expiresAt, 40) : undefined,
        description: s(args.description, 240),
        active: false,
        isActive: false,
        usedCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const cols = STORE_POLICIES.coupons.toColumns!(couponId, docData);
      const { error } = await supabase.from('coupons').insert({ id: couponId, ...cols });
      if (error) throw error;

      const card: DraftArtifactCard = {
        entityType: 'coupon',
        id: couponId,
        title: `${code} (${discountType === 'percentage' ? `${discountValue}% off` : `₹${discountValue} off`})`,
        status: 'inactive',
        editorTab: 'coupons',
        entityId: couponId,
        warnings: ['Coupon created INACTIVE — review limits and activate when ready.'],
      };
      ctx.createdDrafts.push(card);

      return { tier: 2, ok: true, summary: `Drafted inactive coupon ${code}.`, data: { draft: card } };
    }

    if (toolName === 'draft_faq_or_announcement') {
      const kind = args.type === 'announcement' ? 'announcement' : 'faq';
      const title = s(args.title, 200);
      const content = s(args.content, 1500);
      if (!title || !content) {
        return { tier: 2, ok: false, summary: 'Title and content are required.', data: { error: 'Missing fields' } };
      }
      const id = makeShortId(kind === 'faq' ? 'faq' : 'ann');
      const nowIso = new Date().toISOString();

      if (kind === 'faq') {
        const docData = {
          id,
          question: title,
          answer: content,
          category: s(args.category, 60) || 'General',
          order: 99,
          published: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const { error } = await supabase.from('faqs').insert({ id, sort_order: 99, data: docData });
        if (error) throw error;
      } else {
        const docData = {
          id,
          title,
          text: content,
          message: content,
          active: false,
          order: 99,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const { error } = await supabase.from('announcements').insert({ id, active: false, sort_order: 99, data: docData });
        if (error) throw error;
      }

      const card: DraftArtifactCard = {
        entityType: kind,
        id,
        title,
        status: 'inactive',
        editorTab: 'content',
        entityId: id,
        warnings: ['Saved inactive/draft for admin review before displaying on storefront.'],
      };
      ctx.createdDrafts.push(card);

      return { tier: 2, ok: true, summary: `Drafted ${kind}: "${title}".`, data: { draft: card } };
    }

    // -------------------------------------------------------------------
    // TIER 3: CONFIRM-GATED LIVE MUTATIONS (PROPOSE ONLY!)
    // -------------------------------------------------------------------
    if (toolName === 'propose_update_product_pricing_stock') {
      const target = await findProductByIdOrSlug(supabase, args.productIdOrSlug, ctx.lastToolContext);
      if (!target) {
        return { tier: 3, ok: false, summary: `Product "${args.productIdOrSlug}" not found.`, data: { error: 'Not found' } };
      }
      const doc = rowToDocument(target);
      const before = {
        price: Number(target.price ?? doc.price ?? 0),
        mrp: Number(doc.compareAtPrice ?? doc.mrp ?? 0) || null,
        stock: Number(target.stock ?? doc.stock ?? 0),
        status: String(target.status || doc.status || 'draft'),
      };
      const after = {
        price: args.price !== undefined ? posNum(args.price, before.price, 500_000) : before.price,
        mrp: args.mrp !== undefined ? posNum(args.mrp, before.mrp || 0, 500_000) : before.mrp,
        stock: args.stock !== undefined ? nonNegInt(args.stock, before.stock, 100_000) : before.stock,
        status:
          args.status && ['published', 'draft', 'archived'].includes(String(args.status))
            ? String(args.status)
            : before.status,
      };
      const images = Array.isArray(doc.images) ? doc.images.filter(Boolean) : doc.thumbnail ? [doc.thumbnail] : [];
      const warnings: string[] = [];
      if (after.status === 'published' && images.length === 0) {
        warnings.push('Warning: This item has 0 photos! Upload a daylight image via catalog-media before publishing.');
      }
      if (after.mrp && after.price > after.mrp) {
        warnings.push('Warning: Selling price is higher than MRP.');
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'update_product_pricing_stock',
          payload: { productId: target.id, ...after },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'update_product_pricing_stock',
        title: `Update "${doc.name || target.name}"`,
        summary: `Price ₹${before.price}→₹${after.price}, Stock ${before.stock}→${after.stock}, Status ${before.status}→${after.status}`,
        before,
        after,
        warnings,
        expiresAt,
        targetAdminTab: 'products',
      };
      ctx.pendingActions.push(proposal);

      return {
        tier: 3,
        ok: true,
        summary: `Proposal created for "${doc.name || target.name}". Waiting for admin Confirm click.`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_update_product_details') {
      const target = await findProductByIdOrSlug(supabase, args.productIdOrSlug, ctx.lastToolContext);
      if (!target) {
        return { tier: 3, ok: false, summary: `Product "${args.productIdOrSlug}" not found.`, data: { error: 'Not found' } };
      }
      const doc = rowToDocument(target);
      const type = resolveEffectiveProductType({ ...doc, product_type: target.product_type });
      const before: Record<string, any> = {};
      const after: Record<string, any> = {};
      const patch: Record<string, any> = {};

      if (typeof args.name === 'string' && s(args.name, 160)) {
        before.name = doc.name || target.name || '';
        after.name = s(args.name, 160);
        patch.name = after.name;
      }
      if (typeof args.slug === 'string' && s(args.slug, 160)) {
        const nextSlug = slugifyTitle(s(args.slug, 160));
        if (nextSlug) {
          before.slug = doc.slug || target.slug || '';
          after.slug = nextSlug;
          patch.slug = nextSlug;
          if (type === 'kit') {
            patch.linkedProjectSlug = nextSlug;
            patch.projectSlug = nextSlug;
          }
        }
      }
      if (args.price !== undefined) {
        before.price = Number(target.price ?? doc.price ?? 0);
        after.price = posNum(args.price, before.price, 500_000);
        patch.price = after.price;
      }
      if (args.mrp !== undefined) {
        before.mrp = Number(doc.compareAtPrice ?? doc.mrp ?? 0) || null;
        after.mrp = posNum(args.mrp, before.mrp || 0, 500_000);
        patch.mrp = after.mrp;
        patch.compareAtPrice = after.mrp;
      }
      if (args.stock !== undefined) {
        before.stock = Number(target.stock ?? doc.stock ?? 0);
        after.stock = nonNegInt(args.stock, before.stock, 100_000);
        patch.stock = after.stock;
      }
      if (args.status && ['published', 'draft', 'archived'].includes(String(args.status))) {
        before.status = String(target.status || doc.status || 'draft');
        after.status = String(args.status);
        patch.status = after.status;
      }
      if (typeof args.shortDescription === 'string') {
        before.shortDescription = s(doc.shortDescription, 140);
        after.shortDescription = s(args.shortDescription, 320);
        patch.shortDescription = after.shortDescription;
      }
      if (typeof args.description === 'string') {
        before.description = s(doc.description, 120);
        after.description = s(args.description, 4000);
        patch.description = after.description;
      }
      if (args.specs !== undefined) {
        const cleanSpecs = sanitizeSpecs(args.specs);
        before.specsCount = Array.isArray(doc.specs) ? doc.specs.length : 0;
        after.specsCount = cleanSpecs.length;
        patch.specs = cleanSpecs;
      }
      if (Array.isArray(args.inTheBox)) {
        const cleanBox = sanitizeStringArray(args.inTheBox, 40, 200);
        before.inTheBoxCount = Array.isArray(doc.includedItems) ? doc.includedItems.length : 0;
        after.inTheBoxCount = cleanBox.length;
        patch.includedItems = cleanBox;
      }
      if (Array.isArray(args.faqs)) {
        const cleanFaqs = sanitizeFaqs(args.faqs);
        before.faqsCount = Array.isArray(doc.faqs) ? doc.faqs.length : 0;
        after.faqsCount = cleanFaqs.length;
        patch.faqs = cleanFaqs;
      }
      if (Array.isArray(args.tags)) {
        const cleanTags = sanitizeStringArray(args.tags, 15, 60);
        before.tags = Array.isArray(doc.tags) ? doc.tags : [];
        after.tags = cleanTags;
        patch.tags = cleanTags;
      }

      if (Object.keys(patch).length === 0) {
        return { tier: 3, ok: false, summary: 'No editable fields provided in proposal.', data: { error: 'No fields' } };
      }

      const images = Array.isArray(doc.images) ? doc.images.filter(Boolean) : doc.thumbnail ? [doc.thumbnail] : [];
      const warnings: string[] = [];
      if (patch.status === 'published' && images.length === 0) {
        warnings.push('Warning: This item has 0 photos! Upload a daylight image via catalog-media before publishing.');
      }
      const nextPrice = patch.price ?? Number(target.price ?? doc.price ?? 0);
      const nextMrp = patch.mrp ?? Number(doc.compareAtPrice ?? doc.mrp ?? 0);
      if (nextMrp > 0 && nextPrice > nextMrp) {
        warnings.push('Warning: Selling price is higher than MRP.');
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'update_product_details',
          payload: { productId: target.id, patch },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'update_product_details',
        title: `Edit Details: "${doc.name || target.name}"`,
        summary: `Proposes updating ${Object.keys(after).join(', ')} on ${doc.sku || target.id}.`,
        before,
        after,
        warnings,
        expiresAt,
        targetAdminTab: type === 'kit' ? 'projects' : 'products',
      };
      ctx.pendingActions.push(proposal);

      return {
        tier: 3,
        ok: true,
        summary: `Prepared detail update proposal for "${doc.name || target.name}" (${Object.keys(after).join(', ')}).`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_unlink_part_from_lab') {
      const target = await findProductByIdOrSlug(supabase, args.productIdOrSlug, ctx.lastToolContext);
      if (!target) {
        return { tier: 3, ok: false, summary: `Product "${args.productIdOrSlug}" not found.`, data: { error: 'Not found' } };
      }
      const doc = rowToDocument(target);
      const type = resolveEffectiveProductType({ ...doc, product_type: target.product_type });
      if (type === 'kit') {
        return {
          tier: 3,
          ok: false,
          summary: `Blocked: "${doc.name || target.name}" is a Project Kit (product_type='kit') and must keep its Digital Lab link.`,
          data: { error: 'Cannot unlink a Project Kit from its Digital Lab.' },
        };
      }

      const before = {
        linkedProjectSlug: doc.linkedProjectSlug || null,
        projectSlug: doc.projectSlug || null,
        projectId: doc.projectId || null,
      };
      const after = {
        linkedProjectSlug: null,
        projectSlug: null,
        projectId: null,
      };

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'unlink_part_from_lab',
          payload: { productId: target.id },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'unlink_part_from_lab',
        title: `Unlink Spare Part "${doc.name || target.name}" from Digital Lab`,
        summary: 'Clears linkedProjectSlug, projectSlug, and projectId so this spare part never unlocks Digital Labs.',
        before,
        after,
        warnings: [],
        expiresAt,
        targetAdminTab: 'products',
      };
      ctx.pendingActions.push(proposal);

      return {
        tier: 3,
        ok: true,
        summary: `Prepared unlink proposal for Spare Part "${doc.name || target.name}".`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_bulk_update_stock_or_price') {
      const rawUpdates = Array.isArray(args.updates) ? args.updates.slice(0, 15) : [];
      if (rawUpdates.length === 0) {
        return { tier: 3, ok: false, summary: 'No product updates provided.', data: { error: 'updates array required' } };
      }

      const resolvedUpdates: Array<{
        productId: string;
        label: string;
        price?: number;
        mrp?: number;
        stock?: number;
        status?: string;
      }> = [];
      const before: Record<string, string> = {};
      const after: Record<string, string> = {};
      const warnings: string[] = [];

      for (const item of rawUpdates) {
        const target = await findProductByIdOrSlug(supabase, item?.productIdOrSlug, ctx.lastToolContext);
        if (!target) continue;
        const doc = rowToDocument(target);
        const label = doc.sku ? `${doc.sku} (${s(doc.name || target.name, 28)})` : s(doc.name || target.name, 36);
        const prevPrice = Number(target.price ?? doc.price ?? 0);
        const prevMrp = Number(doc.compareAtPrice ?? doc.mrp ?? 0) || null;
        const prevStock = Number(target.stock ?? doc.stock ?? 0);
        const prevStatus = String(target.status || doc.status || 'draft');

        const nextPrice = item.price !== undefined ? posNum(item.price, prevPrice, 500_000) : prevPrice;
        const nextMrp = item.mrp !== undefined ? posNum(item.mrp, prevMrp || 0, 500_000) : prevMrp;
        const nextStock = item.stock !== undefined ? nonNegInt(item.stock, prevStock, 100_000) : prevStock;
        const nextStatus =
          item.status && ['published', 'draft', 'archived'].includes(String(item.status))
            ? String(item.status)
            : prevStatus;

        before[label] = `₹${prevPrice} · Stock ${prevStock} · ${prevStatus}`;
        after[label] = `₹${nextPrice} · Stock ${nextStock} · ${nextStatus}`;

        const images = Array.isArray(doc.images) ? doc.images.filter(Boolean) : doc.thumbnail ? [doc.thumbnail] : [];
        if (nextStatus === 'published' && images.length === 0) {
          warnings.push(`${label} has 0 photos — upload a photo before publishing.`);
        }
        if (nextMrp && nextPrice > nextMrp) {
          warnings.push(`${label}: selling price ₹${nextPrice} > MRP ₹${nextMrp}.`);
        }

        resolvedUpdates.push({
          productId: String(target.id),
          label,
          price: nextPrice,
          mrp: nextMrp ?? undefined,
          stock: nextStock,
          status: nextStatus,
        });
      }

      if (resolvedUpdates.length === 0) {
        return { tier: 3, ok: false, summary: 'None of the specified products were found.', data: { error: 'No matches' } };
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'bulk_update_stock_or_price',
          payload: { updates: resolvedUpdates },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'bulk_update_stock_or_price',
        title: `Bulk Update ${resolvedUpdates.length} Product(s)`,
        summary: `Updates price/stock/status across ${resolvedUpdates.length} catalog item(s).`,
        before,
        after,
        warnings,
        expiresAt,
        targetAdminTab: 'inventory',
      };
      ctx.pendingActions.push(proposal);

      return {
        tier: 3,
        ok: true,
        summary: `Prepared bulk update proposal for ${resolvedUpdates.length} item(s).`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_sync_kits_to_labs') {
      const products = await safeSelectTable(supabase, 'products', '*', 500);
      const kitCount = products.filter(
        (p) => resolveEffectiveProductType({ ...(p.data || {}), product_type: p.product_type }) === 'kit'
      ).length;

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'sync_kits_to_labs',
          payload: { triggeredAt: new Date().toISOString() },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'sync_kits_to_labs',
        title: 'Sync All Project Kits → Digital Labs',
        summary: `Idempotently upserts public.projects records for ${kitCount} Project Kit(s), preserving existing curriculum fields.`,
        before: { kitsInProducts: kitCount },
        after: { action: 'syncAllKitsToProjects', clearSeoCache: true },
        warnings: ['Spare parts (product_type="part") will be skipped automatically.'],
        expiresAt,
        targetAdminTab: 'projects',
      };
      ctx.pendingActions.push(proposal);

      return {
        tier: 3,
        ok: true,
        summary: `Prepared sync proposal for ${kitCount} kit(s). Waiting for admin confirmation.`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_toggle_coupon') {
      const needle = s(args.couponIdOrCode, 64);
      const coupons = await safeSelectTable(supabase, 'coupons', '*', 200);
      const match = coupons.find(
        (c) =>
          String(c.id).toLowerCase() === needle.toLowerCase() ||
          String(c.code || c.data?.code || '').toLowerCase() === needle.toLowerCase()
      );
      if (!match) {
        return { tier: 3, ok: false, summary: `Coupon "${needle}" not found.`, data: { error: 'Not found' } };
      }
      const nextActive = Boolean(args.active);
      const prevActive = Boolean(match.is_active ?? match.data?.isActive);
      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'toggle_coupon',
          payload: { couponId: match.id, code: match.code || match.data?.code, active: nextActive },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'toggle_coupon',
        title: `${nextActive ? 'Activate' : 'Pause'} Coupon ${match.code || match.data?.code}`,
        summary: `Changes coupon status from ${prevActive ? 'ACTIVE' : 'PAUSED'} to ${nextActive ? 'ACTIVE' : 'PAUSED'}.`,
        before: { code: match.code || match.data?.code, active: prevActive },
        after: { code: match.code || match.data?.code, active: nextActive },
        warnings: nextActive ? ['Customers will immediately be able to redeem this coupon at checkout.'] : [],
        expiresAt,
        targetAdminTab: 'coupons',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared coupon toggle proposal.`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_send_broadcast') {
      const title = s(args.title, 140);
      const message = s(args.message, 500);
      const audience = args.audience === 'specific_email' ? 'specific_email' : 'all';
      const targetEmail = s(args.targetEmail, 160).toLowerCase();
      const targetUrl = sanitizeSafeUrl(args.targetUrl) || '/';

      if (!title || !message) {
        return { tier: 3, ok: false, summary: 'Title and message are required.', data: { error: 'Missing fields' } };
      }
      if (audience === 'specific_email' && !targetEmail) {
        return { tier: 3, ok: false, summary: 'targetEmail required for specific_email audience.', data: { error: 'Missing email' } };
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'send_broadcast',
          payload: { title, message, targetUrl, audience, targetEmail: targetEmail || null },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'send_broadcast',
        title: `Send Notification Broadcast`,
        summary: `In-app + FCM push to ${audience === 'all' ? 'ALL registered users' : targetEmail}`,
        before: { recipients: audience === 'all' ? 'All users' : targetEmail },
        after: { title, message, targetUrl },
        warnings:
          audience === 'all'
            ? ['This sends an irreversible in-app & push notification to ALL users immediately.']
            : [],
        expiresAt,
        targetAdminTab: 'notifications',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: 'Prepared broadcast proposal. Waiting for admin confirmation.', data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_update_order_tracking') {
      const orderId = s(args.orderId, 80);
      const { data: orderRow } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
      if (!orderRow) {
        return { tier: 3, ok: false, summary: `Order "${orderId}" not found.`, data: { error: 'Not found' } };
      }
      const d = orderRow.data && typeof orderRow.data === 'object' ? orderRow.data : {};
      const nextStatus = s(args.fulfillmentStatus, 40);
      const courierName = s(args.courierName, 80) || d.courierName || '';
      const awbNumber = s(args.awbNumber, 80) || d.trackingId || d.awbNumber || '';
      const trackingUrl = args.trackingUrl ? sanitizeSafeUrl(args.trackingUrl) : d.trackingUrl || null;

      const before = {
        fulfillmentStatus: orderRow.fulfillment_status || d.fulfillmentStatus || 'pending',
        courierName: d.courierName || null,
        awbNumber: d.trackingId || d.awbNumber || null,
      };
      const after = {
        fulfillmentStatus: nextStatus,
        courierName: courierName || null,
        awbNumber: awbNumber || null,
        trackingUrl,
      };

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'update_order_tracking',
          payload: { orderId, ...after },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'update_order_tracking',
        title: `Update Tracking for #${orderRow.order_number || orderId}`,
        summary: `Status ${before.fulfillmentStatus} → ${after.fulfillmentStatus}${after.awbNumber ? ` · AWB ${after.awbNumber}` : ''}`,
        before,
        after,
        warnings: ['Customer will receive an order/shipping notification when confirmed.'],
        expiresAt,
        targetAdminTab: 'orders',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: 'Prepared order tracking update proposal.', data: { awaitingConfirmation: true, proposal } };
    }

    // -------------------------------------------------------------------
    // TIER 4: HARD-BLOCKED HIGH-RISK ACTIONS
    // -------------------------------------------------------------------
    if (toolName === 'explain_restricted_action') {
      const action = s(args.action, 160);
      const reason = s(args.reason, 400);
      const tab = s(args.targetAdminTab, 40) || 'orders';
      const entityId = s(args.entityId, 120) || undefined;
      ctx.quickLinks.push({
        label: `Open ${tab.charAt(0).toUpperCase() + tab.slice(1)} →`,
        tab,
        entityId,
        riskLevel: 'high',
        reason,
      });
      return {
        tier: 4,
        ok: true,
        summary: `Restricted action blocked: "${action}". Provided deep link to Admin "${tab}" tab.`,
        data: { blocked: true, action, reason, targetAdminTab: tab, entityId },
      };
    }

    return { tier: 1, ok: false, summary: `Unhandled tool ${toolName}`, data: {} };
  } catch (err: any) {
    return {
      tier,
      ok: false,
      summary: `Tool ${toolName} failed: ${err?.message || 'Unknown error'}`,
      data: { error: err?.message || 'Unknown error' },
    };
  }
}

// =========================================================================
// Tier-3 Confirmed Mutation Executor
// =========================================================================

export async function executeConfirmedAction(params: {
  supabase: any;
  adminUser: { uid: string; email?: string };
  actionToken: string;
  actionSecret?: string;
  onInvalidateSeoCache?: () => void;
}): Promise<{ ok: true; summary: string; affectedEntity: Record<string, any> } | { ok: false; status: number; error: string }> {
  const verified = verifyAdminActionToken(params.actionToken, params.adminUser.uid, params.actionSecret);
  if (verified.valid === false) {
    const failed = verified as { valid: false; error: string };
    return { ok: false, status: 403, error: failed.error };
  }

  const { actionType, payload } = verified.data;
  const { supabase } = params;

  try {
    if (actionType === 'update_product_pricing_stock') {
      const { productId, price, mrp, stock, status } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Product no longer exists.' };

      const nextData = {
        ...(existing.data || {}),
        price,
        compareAtPrice: mrp ?? existing.data?.compareAtPrice,
        mrp: mrp ?? existing.data?.mrp,
        stock,
        status,
        updatedAt: new Date().toISOString(),
      };
      const cols = STORE_POLICIES.products.toColumns!(productId, nextData);
      const { data: updated, error: updErr } = await supabase
        .from('products')
        .update(cols)
        .eq('id', productId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      if (updated?.product_type === 'kit') {
        await syncProductKitToProject(supabase, updated);
      }
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Updated "${updated.name}": ₹${updated.price}, stock ${updated.stock}, status ${updated.status}.`,
        affectedEntity: { type: 'product', id: productId, name: updated.name, price: updated.price, stock: updated.stock, status: updated.status },
      };
    }

    if (actionType === 'update_product_details') {
      const { productId, patch } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Product no longer exists.' };

      const nextData = {
        ...(existing.data || {}),
        ...(patch || {}),
        updatedAt: new Date().toISOString(),
      };
      const cols = STORE_POLICIES.products.toColumns!(productId, nextData);
      const { data: updated, error: updErr } = await supabase
        .from('products')
        .update(cols)
        .eq('id', productId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      if (updated?.product_type === 'kit') {
        await syncProductKitToProject(supabase, updated);
      }
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Updated details for "${updated.name}" (${Object.keys(patch || {}).join(', ')}).`,
        affectedEntity: { type: 'product', id: productId, name: updated.name, slug: updated.slug },
      };
    }

    if (actionType === 'unlink_part_from_lab') {
      const { productId } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Product no longer exists.' };

      const nextData = {
        ...(existing.data || {}),
        productType: 'part',
        product_type: 'part',
        linkedProjectSlug: null,
        projectSlug: null,
        projectId: null,
        updatedAt: new Date().toISOString(),
      };
      const cols = STORE_POLICIES.products.toColumns!(productId, nextData);
      const { data: updated, error: updErr } = await supabase
        .from('products')
        .update(cols)
        .eq('id', productId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Cleared Digital Lab links on Spare Part "${updated.name}".`,
        affectedEntity: { type: 'product', id: productId, name: updated.name, product_type: 'part' },
      };
    }

    if (actionType === 'bulk_update_stock_or_price') {
      const updates: any[] = Array.isArray(payload.updates) ? payload.updates : [];
      let updatedCount = 0;
      for (const item of updates) {
        const { data: existing } = await supabase
          .from('products')
          .select('*')
          .eq('id', item.productId)
          .maybeSingle();
        if (!existing) continue;

        const nextData = {
          ...(existing.data || {}),
          ...(item.price !== undefined ? { price: item.price } : {}),
          ...(item.mrp !== undefined ? { mrp: item.mrp, compareAtPrice: item.mrp } : {}),
          ...(item.stock !== undefined ? { stock: item.stock } : {}),
          ...(item.status !== undefined ? { status: item.status } : {}),
          updatedAt: new Date().toISOString(),
        };
        const cols = STORE_POLICIES.products.toColumns!(item.productId, nextData);
        const { data: updated, error: updErr } = await supabase
          .from('products')
          .update(cols)
          .eq('id', item.productId)
          .select('*')
          .single();
        if (updErr) throw updErr;

        if (updated?.product_type === 'kit') {
          await syncProductKitToProject(supabase, updated);
        }
        updatedCount += 1;
      }
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Applied bulk updates to ${updatedCount} product(s).`,
        affectedEntity: { type: 'bulk_product_update', updatedCount },
      };
    }

    if (actionType === 'sync_kits_to_labs') {
      const result = await syncAllKitsToProjects(supabase);
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Synced ${result.synced} Project Kit(s) to Digital Labs (${result.skipped} spare parts skipped).`,
        affectedEntity: { type: 'catalog_sync', ...result },
      };
    }

    if (actionType === 'toggle_coupon') {
      const { couponId, code, active } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('coupons')
        .select('*')
        .eq('id', couponId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Coupon not found.' };

      const nextData = {
        ...(existing.data || {}),
        active: Boolean(active),
        isActive: Boolean(active),
        updatedAt: new Date().toISOString(),
      };
      const { error: updErr } = await supabase
        .from('coupons')
        .update({ is_active: Boolean(active), data: nextData })
        .eq('id', couponId);
      if (updErr) throw updErr;
      return {
        ok: true,
        summary: `Coupon ${code || couponId} is now ${active ? 'ACTIVE' : 'PAUSED'}.`,
        affectedEntity: { type: 'coupon', id: couponId, code, active: Boolean(active) },
      };
    }

    if (actionType === 'send_broadcast') {
      const { title, message, targetUrl, audience, targetEmail } = payload;
      let targetUserIds: string[] = [];
      if (audience === 'specific_email' && targetEmail) {
        const { data: users } = await supabase
          .from('users')
          .select('id, email')
          .eq('email', String(targetEmail).toLowerCase())
          .limit(5);
        targetUserIds = (users || []).map((u: any) => String(u.id)).filter(Boolean);
      } else {
        const { data: users } = await supabase.from('users').select('id').limit(2000);
        targetUserIds = (users || []).map((u: any) => String(u.id)).filter(Boolean);
      }

      if (targetUserIds.length > 0) {
        const rows = targetUserIds.map((uid) => ({
          user_id: uid,
          type: 'promo',
          title: String(title).slice(0, 180),
          body: String(message).slice(0, 600),
          action_url: sanitizeSafeUrl(targetUrl) || '/',
          metadata: { broadcast: audience === 'all', sentBy: params.adminUser.email || params.adminUser.uid, source: 'admin_ai_copilot' },
        }));
        const { error } = await supabase.from('user_notifications').insert(rows);
        if (error) throw error;

        void (async () => {
          try {
            const channelId = resolvePushChannelId('promo', false);
            if (audience === 'specific_email' && targetUserIds[0]) {
              await sendPushToUser(targetUserIds[0], { type: 'promo', title, body: message, actionUrl: targetUrl, channelId, isAdmin: false });
            } else {
              const { data: tokenRows } = await supabase.from('user_device_tokens').select('fcm_token').limit(2000);
              const tokens = (tokenRows || []).map((r: any) => String(r?.fcm_token || '')).filter(Boolean);
              if (tokens.length > 0) {
                await sendPushToTokens(tokens, { type: 'promo', title, body: message, actionUrl: targetUrl, channelId, isAdmin: false });
              }
            }
          } catch {
            // Non-blocking push
          }
        })();
      }
      return {
        ok: true,
        summary: `Broadcast sent to ${targetUserIds.length} recipient(s).`,
        affectedEntity: { type: 'broadcast', sentCount: targetUserIds.length, title },
      };
    }

    if (actionType === 'update_order_tracking') {
      const { orderId, fulfillmentStatus, courierName, awbNumber, trackingUrl } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Order not found.' };

      const nextData = {
        ...(existing.data || {}),
        fulfillmentStatus,
        courierName: courierName || existing.data?.courierName || null,
        trackingId: awbNumber || existing.data?.trackingId || null,
        awbNumber: awbNumber || existing.data?.awbNumber || null,
        trackingUrl: trackingUrl || existing.data?.trackingUrl || null,
        updatedAt: new Date().toISOString(),
      };
      const { error: updErr } = await supabase
        .from('orders')
        .update({ fulfillment_status: fulfillmentStatus, data: nextData })
        .eq('id', orderId);
      if (updErr) throw updErr;

      if (existing.user_id) {
        void notifyOrderStatusUpdated({
          orderId,
          userId: String(existing.user_id),
          status: fulfillmentStatus,
          courierName,
          trackingId: awbNumber,
        }).catch(() => {});
      }

      return {
        ok: true,
        summary: `Order #${existing.order_number || orderId} updated to ${fulfillmentStatus}.`,
        affectedEntity: { type: 'order', id: orderId, fulfillmentStatus, courierName, awbNumber },
      };
    }

    return { ok: false, status: 400, error: `Unsupported actionType: ${actionType}` };
  } catch (err: any) {
    return { ok: false, status: 500, error: err?.message || 'Failed to apply confirmed action.' };
  }
}
