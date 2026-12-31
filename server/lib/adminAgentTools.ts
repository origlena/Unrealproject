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
import {
  CurriculumStep,
  CurriculumStepType,
  normalizeCurriculumSteps,
  resolveProjectCurriculumSteps,
} from './curriculum.js';
import { normalizeGuideSteps } from './guideSteps.js';
import { auditProductSeo } from './seoAudit.js';
import { diagnoseUserLearnUnlock, grantKitEntitlementsForOrder } from './entitlements.js';
import { listAdminSubmissions, reviewSubmission } from './submissions.js';
import {
  issueCertificateServer,
  revokeCertificateServer,
  sanitizePublicCertificate,
} from './certificates.js';
import {
  escapeHtml,
  getEmailActivityStatus,
  getSmtpConfig,
  isValidEmailAddress,
  renderBrandedEmail,
  sendEmail,
  SendEmailOptions,
  SendEmailResult,
} from './mailer.js';

export type ToolTier = 1 | 2 | 3 | 4;

export interface TablePreviewCard {
  id: string;
  table: string;
  title: string;
  columns: string[];
  rows: Array<Record<string, any>>;
  totalCount: number;
  returnedCount: number;
  source: 'rpc_schema' | 'live_query' | 'fallback_schema';
  redactedFields: string[];
  querySummary?: string;
}

export interface DraftArtifactCard {
  entityType: 'kit' | 'part' | 'lab_curriculum' | 'coupon' | 'faq' | 'announcement' | 'category';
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
    | 'update_order_tracking'
    | 'update_lab_section'
    | 'review_submission'
    | 'manage_certificate'
    | 'grant_lab_entitlement'
    | 'repair_order_entitlements'
    | 'moderate_review_or_feedback'
    | 'update_storefront_content'
    | 'send_email';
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
  sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
  onInvalidateSeoCache?: () => void;
  lastToolContext?: LastToolContext;
  createdDrafts: DraftArtifactCard[];
  pendingActions: PendingActionProposal[];
  quickLinks: QuickLinkPill[];
  tablePreviews?: TablePreviewCard[];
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
// Live Supabase Public Schema Allowlist & Redaction Helpers (V3)
// =========================================================================

export const FALLBACK_ALLOWED_PUBLIC_TABLES: readonly string[] = [
  'products',
  'projects',
  'categories',
  'orders',
  'users',
  'profiles',
  'user_addresses',
  'user_entitlements',
  'user_progress',
  'user_notifications',
  'user_device_tokens',
  'submissions',
  'certificates',
  'coupons',
  'feedback',
  'product_reviews',
  'faqs',
  'announcements',
  'hero_banners',
  'site_content',
  'wishlists',
  'digital_lab_sessions',
  'lab_evidence',
  'payment_sessions',
  'upi_sessions',
  'unmatched_upi_credits',
  'webhook_events',
  'admin_ai_sessions',
  'admin_ai_audit_logs',
];

const SAFE_IDENT_RE = /^[a-zA-Z0-9_]+$/;
const SENSITIVE_FIELD_RE =
  /(fcm_token|password|passwd|secret|webhook_secret|access_token|refresh_token|auth_token|api_key|apikey|signature|raw_payload|private_key|service_role|^token$)/i;
const BLOCKED_SITE_CONTENT_KEY_RE =
  /(secret|token|password|passwd|api_?key|webhook|private_?key|service_?role|credential|auth_key)/i;
const VALID_FILTER_OPS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'ilike', 'is', 'in']);
const MAX_JSON_BLOB_CHARS = 3000;

interface SchemaColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
}

interface SchemaTableInfo {
  tableName: string;
  columns: SchemaColumnInfo[];
  rowCount: number | null;
}

const schemaCacheByClient = new WeakMap<object, { expiresAt: number; tables: SchemaTableInfo[]; source: 'rpc_schema' | 'fallback_schema' }>();

function isValidPublicTableName(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean) return false;
  if (clean.includes('.') || clean.includes(';') || clean.includes(' ')) return false;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('auth') && lower.includes('_') && !FALLBACK_ALLOWED_PUBLIC_TABLES.includes(lower)
  ) {
    return false;
  }
  if (lower.startsWith('pg_') || lower.startsWith('storage_') || lower.startsWith('vault_')) {
    return false;
  }
  return SAFE_IDENT_RE.test(clean);
}

export function redactSensitiveValue(
  value: any,
  redactedSet: Set<string>,
  depth = 0
): any {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > MAX_JSON_BLOB_CHARS
      ? `${value.slice(0, MAX_JSON_BLOB_CHARS)}… [truncated]`
      : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 6) return '[nested]';

  if (Array.isArray(value)) {
    const out = value.slice(0, 50).map((item) => redactSensitiveValue(item, redactedSet, depth + 1));
    const serialized = JSON.stringify(out);
    if (serialized.length > MAX_JSON_BLOB_CHARS && depth > 0) {
      return `${serialized.slice(0, MAX_JSON_BLOB_CHARS)}… [truncated]`;
    }
    return out;
  }

  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_FIELD_RE.test(k)) {
        redactedSet.add(k);
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveValue(v, redactedSet, depth + 1);
      }
    }
    if (depth > 0) {
      try {
        const serialized = JSON.stringify(out);
        if (serialized.length > MAX_JSON_BLOB_CHARS) {
          return `${serialized.slice(0, MAX_JSON_BLOB_CHARS)}… [truncated]`;
        }
      } catch {
        return '[unserializable]';
      }
    }
    return out;
  }

  return String(value);
}

async function resolvePublicSchema(
  supabase: any
): Promise<{ tables: SchemaTableInfo[]; source: 'rpc_schema' | 'fallback_schema' }> {
  if (supabase && typeof supabase === 'object') {
    const cached = schemaCacheByClient.get(supabase);
    if (cached && cached.expiresAt > Date.now()) {
      return { tables: cached.tables, source: cached.source };
    }
  }

  if (typeof supabase?.rpc === 'function') {
    try {
      const { data, error } = await supabase.rpc('admin_inspect_public_schema');
      if (!error && Array.isArray(data) && data.length > 0) {
        const tables: SchemaTableInfo[] = data
          .map((row: any) => ({
            tableName: String(row?.table_name || '').trim(),
            columns: Array.isArray(row?.columns)
              ? row.columns.map((c: any) => ({
                  name: String(c?.name || ''),
                  type: String(c?.type || 'unknown'),
                  nullable: Boolean(c?.nullable),
                }))
              : [],
            rowCount:
              row?.row_count !== null && row?.row_count !== undefined && Number.isFinite(Number(row.row_count))
                ? Math.max(0, Number(row.row_count))
                : null,
          }))
          .filter((t: SchemaTableInfo) => isValidPublicTableName(t.tableName));

        if (tables.length > 0) {
          const result = { tables, source: 'rpc_schema' as const };
          if (supabase && typeof supabase === 'object') {
            schemaCacheByClient.set(supabase, { expiresAt: Date.now() + 60_000, ...result });
          }
          return result;
        }
      }
    } catch {
      // Fallback to CraftoLearn static allowlist below
    }
  }

  const fallbackTables: SchemaTableInfo[] = FALLBACK_ALLOWED_PUBLIC_TABLES.map((tableName) => ({
    tableName,
    columns: [],
    rowCount: null,
  }));
  const result = { tables: fallbackTables, source: 'fallback_schema' as const };
  if (supabase && typeof supabase === 'object') {
    schemaCacheByClient.set(supabase, { expiresAt: Date.now() + 30_000, ...result });
  }
  return result;
}

function summarizeRowForPreview(row: Record<string, any>): Record<string, any> {
  const preview: Record<string, any> = {};
  const entries = Object.entries(row).slice(0, 8);
  for (const [k, v] of entries) {
    if (v === null || v === undefined) {
      preview[k] = null;
    } else if (typeof v === 'object') {
      const sVal = JSON.stringify(v);
      preview[k] = sVal.length > 100 ? `${sVal.slice(0, 100)}…` : sVal;
    } else {
      const sVal = String(v);
      preview[k] = sVal.length > 120 ? `${sVal.slice(0, 120)}…` : v;
    }
  }
  return preview;
}

function buildFiveStepVivaFallback(title: string, provided?: any[]): Array<{ question: string; answer: string; concept?: string }> {
  const clean = Array.isArray(provided)
    ? provided
        .filter((q: any) => q && s(q.question, 240))
        .map((q: any) => ({
          question: s(q.question, 240),
          answer: s(q.answer, 600),
          ...(s(q.concept, 80) ? { concept: s(q.concept, 80) } : {}),
        }))
    : [];
  const defaults = [
    {
      question: `What is the primary working principle behind ${title}?`,
      answer: 'A microcontroller reads input signals from sensors, processes thresholds or logic in firmware, and drives output actuators safely.',
      concept: 'Closed-Loop Control',
    },
    {
      question: 'Why must all modules in the circuit share a common GND connection?',
      answer: 'A common ground establishes the same 0V reference potential so digital and analog readings are accurate across modules.',
      concept: 'Ground Reference',
    },
    {
      question: 'How does ESP32 3.3V GPIO logic differ from Arduino Uno 5V logic?',
      answer: 'ESP32 pins are strictly 3.3V tolerant; connecting a 5V sensor signal directly can permanently damage ESP32 GPIOs without a voltage divider or level shifter.',
      concept: 'Logic Level Safety',
    },
    {
      question: 'What is the first troubleshooting step if readings stay stuck at 0 or noise spikes?',
      answer: 'Disconnect power, verify VCC/GND polarity and jumper continuity, and test the module isolated over the Serial Monitor.',
      concept: 'Bench Diagnostics',
    },
    {
      question: 'How would you power this project reliably outside USB for a science exhibition?',
      answer: 'Use a regulated battery pack matching the board VIN/power specs with adequate current headroom for actuators and a power switch.',
      concept: 'Power Budgeting',
    },
  ];
  const merged = [...clean];
  for (const d of defaults) {
    if (merged.length >= 5) break;
    if (!merged.some((x) => x.question.toLowerCase() === d.question.toLowerCase())) {
      merged.push(d);
    }
  }
  return merged.slice(0, 12);
}

// =========================================================================
// Normalized Tool Definitions (V3 — Complete End-to-End Store Ops + Live DB)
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
  {
    name: 'inspect_database_schema',
    description:
      'Tier 1 (Read): Lists all Supabase public tables, column schemas, and row counts via read-only service_role introspection (with graceful fallback allowlist). Never exposes auth.*, storage.*, or vault.*.',
    parameters: {
      type: 'object',
      properties: {
        tableName: { type: 'string', description: 'Optional specific public table name to inspect.' },
      },
    },
  },
  {
    name: 'query_supabase_table',
    description:
      'Tier 1 (Read): Safely queries any allowlisted Supabase public table with structured filters (eq/neq/gt/gte/lt/lte/ilike/is/in), sorting, limit<=50, or countOnly. Redacts secrets/tokens/signatures and truncates oversized JSONB blobs.',
    parameters: {
      type: 'object',
      properties: {
        table: { type: 'string', description: 'Exact public table name (e.g. products, projects, orders, submissions, certificates, categories, users, coupons).' },
        select: { type: 'string', description: 'Optional comma-separated column names (default "*").' },
        filters: {
          type: 'array',
          description: 'Optional structured filter predicates.',
          items: {
            type: 'object',
            properties: {
              column: { type: 'string' },
              op: { type: 'string', enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'ilike', 'is', 'in'] },
              value: { description: 'Filter value (string, number, boolean, null, or array for "in").' },
            },
            required: ['column', 'op', 'value'],
          },
        },
        orderBy: { type: 'string', description: 'Optional column name to sort by.' },
        ascending: { type: 'boolean', description: 'Sort ascending if true (default false).' },
        limit: { type: 'number', description: 'Max rows to return (default 20, hard cap 50).' },
        offset: { type: 'number', description: 'Optional row offset for pagination.' },
        countOnly: { type: 'boolean', description: 'If true, returns only the exact row count without row data.' },
      },
      required: ['table'],
    },
  },
  {
    name: 'get_entity_full_record',
    description:
      'Tier 1 (Read): Fetches a single full record from any allowlisted public table by ID, slug, SKU, code, or certificate_id with automatic secret redaction.',
    parameters: {
      type: 'object',
      properties: {
        table: { type: 'string' },
        idOrSlug: { type: 'string' },
      },
      required: ['table', 'idOrSlug'],
    },
  },
  {
    name: 'list_submissions_and_certificates',
    description:
      'Tier 1 (Read): Lists V9 student build photo submissions (with 5-day expiry countdown) and issued/revoked dual-signature CL-CERT-* certificates.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', 'pending', 'approved', 'rejected', 'expired'] },
        limit: { type: 'number', description: 'Max entries per list (default 20, max 50).' },
      },
    },
  },
  {
    name: 'lookup_customer_360',
    description:
      'Tier 1 (Read): 360-degree customer snapshot by email, name, or user ID — orders, Digital Lab entitlements, progress, build submissions, certificates, and masked city/pincode from saved addresses.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Customer email, name, or user ID.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'diagnose_user_learn_unlock',
    description:
      'Tier 1 (Read): Diagnoses why a customer Learn Guide is locked or unlocked by inspecting public.users, BOTH user_entitlements schemas (id & user_id), and paid/pending orders (items & data.items), highlighting missing kit entitlements or spare-part-only orders.',
    parameters: {
      type: 'object',
      properties: {
        userEmailOrId: { type: 'string', description: 'Customer email address or user ID.' },
        orderIdOrSlug: { type: 'string', description: 'Optional order ID or project kit slug to inspect.' },
      },
      required: ['userEmailOrId'],
    },
  },
  {
    name: 'get_email_activity',
    description:
      'Tier 1 (Read): Returns Gmail SMTP connection status (craftolearn@gmail.com), today\'s sent/failed counts vs daily soft limit (400 / 500 Gmail cap), and recent email_logs entries.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of recent email logs to return (default 15, max 50).' },
      },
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
      'Tier 2 (Safe Draft): Drafts or merges clean 5-Step Linear Learn Guide steps (1. intro -> 2. checklist -> 3. code -> 4. diagram image -> 5. submit for CL-CERT-* verification) onto a Kit project (strictly rejects spare parts; sets needsBenchVerification=true).',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string' },
        mergeMode: { type: 'string', enum: ['replace', 'upsert_steps'], description: 'Default "upsert_steps".' },
        curriculumSteps: {
          type: 'array',
          description: 'Optional structured guide/curriculum steps (intro, checklist/pin_config, code, diagram, submit).',
          items: { type: 'object' },
        },
        modules: { type: 'array', items: { type: 'object' } },
        wiringNotes: { type: 'array', items: { type: 'string' } },
        starterCode: { type: 'string' },
        codeLanguage: { type: 'string', enum: ['arduino', 'cpp', 'micropython'] },
        testingInstructions: { type: 'string' },
        troubleshooting: { type: 'array', items: { type: 'object' } },
        vivaQuestions: { type: 'array', items: { type: 'object' } },
        safetyNotes: { type: 'array', items: { type: 'string' } },
        submissionPrompt: { type: 'string' },
      },
      required: ['productIdOrSlug'],
    },
  },
  {
    name: 'draft_complete_kit_bundle',
    description:
      'Tier 2 (Safe Draft): Atomically drafts a complete Project Kit (status="draft", product_type="kit") AND populates ALL 5 clean Learn Guide steps (1. Intro, 2. Component Checklist, 3. Code, 4. Diagram image guidance, 5. Submit for 5-day build photo review & CL-CERT-* certificate) with needsBenchVerification=true.',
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
        curriculumSteps: { type: 'array', items: { type: 'object' }, description: 'Optional explicit V9 5-step curriculumSteps[].' },
        modules: { type: 'array', items: { type: 'object' }, description: 'Digital Lab curriculum modules.' },
        pinConfigs: { type: 'array', items: { type: 'object' }, description: 'Structured pin-to-pin wiring rows.' },
        wiringNotes: { type: 'array', items: { type: 'string' } },
        starterCode: { type: 'string' },
        codeLanguage: { type: 'string', enum: ['arduino', 'cpp', 'micropython'] },
        testingInstructions: { type: 'string' },
        troubleshooting: { type: 'array', items: { type: 'object' } },
        vivaQuestions: { type: 'array', items: { type: 'object' } },
        safetyNotes: { type: 'array', items: { type: 'string' } },
        submissionPrompt: { type: 'string' },
      },
      required: ['name', 'price', 'shortDescription', 'description'],
    },
  },
  {
    name: 'draft_category',
    description: 'Tier 2 (Safe Draft): Creates a new catalog category strictly as inactive/draft with unique SEO slug.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        slug: { type: 'string' },
        description: { type: 'string' },
        sortOrder: { type: 'number' },
      },
      required: ['name'],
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

  {
    name: 'propose_update_lab_section',
    description:
      'Tier 3 (Confirm-Gated): Proposes updating a single V9 Digital Lab curriculum step (intro, pin_config, code, testing_viva, submission) on a Project Kit (strictly rejects spare parts). Returns a Before -> After approval card.',
    parameters: {
      type: 'object',
      properties: {
        productIdOrSlug: { type: 'string' },
        stepType: { type: 'string', enum: ['intro', 'pin_config', 'code', 'testing_viva', 'submission'] },
        updatedStep: { type: 'object', description: 'Updated V9 step fields (title, contentMarkdown, bomItems, pinConfigs, codeSnippet, codeLanguage, vivaQuestions, submissionPrompt, estimatedMinutes).' },
      },
      required: ['productIdOrSlug', 'stepType', 'updatedStep'],
    },
  },
  {
    name: 'propose_review_submission',
    description:
      'Tier 3 (Confirm-Gated): Proposes approving or rejecting a V9 student build photo submission. On Confirm, runs the official V9 review pipeline (approval auto-issues dual-signature CL-CERT-* certificate and notifies student).',
    parameters: {
      type: 'object',
      properties: {
        submissionId: { type: 'string' },
        action: { type: 'string', enum: ['approve', 'reject'] },
        note: { type: 'string', description: 'Required when action="reject"; optional mentor praise on approve.' },
      },
      required: ['submissionId', 'action'],
    },
  },
  {
    name: 'propose_manage_certificate',
    description:
      'Tier 3 (Confirm-Gated): Proposes issuing a new dual-signature CL-CERT-* certificate or revoking an existing certificate.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['issue', 'revoke'] },
        certificateId: { type: 'string', description: 'Required when action="revoke".' },
        userId: { type: 'string', description: 'Required when action="issue".' },
        recipientName: { type: 'string' },
        recipientEmail: { type: 'string' },
        projectId: { type: 'string' },
        projectSlug: { type: 'string' },
        projectTitle: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    name: 'propose_grant_lab_entitlement',
    description:
      'Tier 3 (Confirm-Gated): Proposes manually granting Digital Lab access to a user for a specific Project Kit (STRICTLY blocks Spare Parts!).',
    parameters: {
      type: 'object',
      properties: {
        userEmailOrId: { type: 'string' },
        projectSlug: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['userEmailOrId', 'projectSlug', 'reason'],
    },
  },
  {
    name: 'propose_repair_order_entitlements',
    description:
      'Tier 3 (Confirm-Gated): Proposes running idempotent server-side grantKitEntitlementsForOrder() to repair missing Learn Guide entitlements for an already-paid/confirmed kit order (STRICTLY skips spare parts).',
    parameters: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Paid/confirmed order ID containing at least one Project Kit.' },
      },
      required: ['orderId'],
    },
  },
  {
    name: 'propose_moderate_review_or_feedback',
    description:
      'Tier 3 (Confirm-Gated): Proposes approving/hiding or posting an official admin reply to a product review or customer feedback entry.',
    parameters: {
      type: 'object',
      properties: {
        entityType: { type: 'string', enum: ['review', 'feedback'] },
        id: { type: 'string' },
        status: { type: 'string' },
        isApproved: { type: 'boolean' },
        adminReply: { type: 'string' },
      },
      required: ['entityType', 'id'],
    },
  },
  {
    name: 'propose_update_storefront_content',
    description:
      'Tier 3 (Confirm-Gated): Proposes updating an announcement, FAQ, category, or non-secret site_content entry with a Before -> After diff card.',
    parameters: {
      type: 'object',
      properties: {
        entityType: { type: 'string', enum: ['announcement', 'faq', 'category', 'site_content'] },
        id: { type: 'string' },
        patch: { type: 'object', description: 'Fields to update (secret/token/password keys are blocked).' },
      },
      required: ['entityType', 'id', 'patch'],
    },
  },
  {
    name: 'propose_send_email',
    description:
      'Tier 3 (Confirm-Gated): Prepares a branded email proposal from craftolearn@gmail.com for admin review. NEVER sends automatically — waits for explicit admin Confirm & Apply click.',
    parameters: {
      type: 'object',
      properties: {
        toEmail: { type: 'string', description: 'Recipient email address.' },
        subject: { type: 'string', description: 'Clear email subject line.' },
        bodyText: { type: 'string', description: 'Plain-text email body (safely escaped into CraftoLearn branded HTML).' },
        orderId: { type: 'string', description: 'Optional related order ID for audit log.' },
        reason: { type: 'string', description: 'Brief internal note explaining why this email is being sent.' },
      },
      required: ['toEmail', 'subject', 'bodyText'],
    },
  },

  // Tier 4 (Hard-blocked)
  {
    name: 'explain_restricted_action',
    description:
      'Tier 4 (Blocked): Use whenever admin asks to approve/reject manual UTR payments, cancel/refund orders, permanently delete products/projects/orders/certificates/users, or change user roles, API secrets, or webhook_events.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string' },
        reason: { type: 'string' },
        targetAdminTab: {
          type: 'string',
          enum: ['dashboard', 'orders', 'catalog', 'projects', 'inventory', 'learning', 'coupons', 'content', 'categories', 'seo', 'notifications', 'feedback', 'certificates', 'storefront', 'community-ops'],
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
  inspect_database_schema: 1,
  query_supabase_table: 1,
  get_entity_full_record: 1,
  list_submissions_and_certificates: 1,
  lookup_customer_360: 1,
  diagnose_user_learn_unlock: 1,
  get_email_activity: 1,
  draft_project_kit: 2,
  draft_spare_part: 2,
  bulk_draft_spare_parts: 2,
  draft_lab_curriculum: 2,
  draft_complete_kit_bundle: 2,
  draft_category: 2,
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
  propose_update_lab_section: 3,
  propose_review_submission: 3,
  propose_manage_certificate: 3,
  propose_grant_lab_entitlement: 3,
  propose_repair_order_entitlements: 3,
  propose_moderate_review_or_feedback: 3,
  propose_update_storefront_content: 3,
  propose_send_email: 3,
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
      const seoAuditResults: Array<{
        id: string;
        slug: string;
        score: number;
        passed: boolean;
        descriptionWordCount: number;
        findingCodes: string[];
      }> = [];
      let seoScoreSum = 0;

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

        const seoAudit = auditProductSeo({
          id: String(row.id),
          slug,
          name,
          description: doc.description,
          shortDescription: doc.shortDescription,
          category: doc.category,
          categoryName: doc.categoryName,
          productType: type,
          thumbnail: doc.thumbnail,
          images: doc.images,
          includedItems: doc.includedItems,
          boxContents: doc.boxContents,
          whatsInTheBox: doc.whatsInTheBox,
          specs: doc.specs,
          specifications: doc.specifications,
          faqs: doc.faqs,
          demoVideoUrl: doc.demoVideoUrl,
          videoUrl: doc.videoUrl,
          youtubeUrl: doc.youtubeUrl,
        });
        seoScoreSum += seoAudit.score;
        seoAuditResults.push({
          id: String(row.id),
          slug,
          score: seoAudit.score,
          passed: seoAudit.passed,
          descriptionWordCount: seoAudit.descriptionWordCount,
          findingCodes: seoAudit.findings.map((f) => f.code),
        });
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
          seoAuditSummary: {
            averageScore:
              products.length > 0 ? Math.round(seoScoreSum / products.length) : 100,
            passedCount: seoAuditResults.filter((r) => r.passed).length,
            warningCount: seoAuditResults.filter((r) => !r.passed).length,
            items: seoAuditResults.slice(0, 100),
          },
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

    if (toolName === 'inspect_database_schema') {
      const targetTable = s(args.tableName, 64);
      if (targetTable && !isValidPublicTableName(targetTable)) {
        return {
          tier: 1,
          ok: false,
          summary: `Blocked: table "${targetTable}" is not a valid public schema table name.`,
          data: { error: 'Invalid or restricted table name.' },
        };
      }

      const { tables, source } = await resolvePublicSchema(supabase);
      const filtered = targetTable
        ? tables.filter((t) => t.tableName.toLowerCase() === targetTable.toLowerCase())
        : tables;

      if (targetTable && filtered.length === 0) {
        return {
          tier: 1,
          ok: false,
          summary: `Table "${targetTable}" is not in the allowlisted Supabase public schema.`,
          data: { error: 'Table not allowed or not found.', allowedTables: tables.map((t) => t.tableName) },
        };
      }

      // Compute exact head counts for fallback schema or when inspecting a specific table
      const enriched = await Promise.all(
        filtered.map(async (t) => {
          let rowCount = t.rowCount;
          if (rowCount === null || targetTable) {
            try {
              const res = await supabase
                .from(t.tableName)
                .select('*', { count: 'exact', head: true });
              if (!res?.error && typeof res?.count === 'number') {
                rowCount = res.count;
              }
            } catch {
              // Ignore missing optional table
            }
          }
          return {
            tableName: t.tableName,
            rowCount,
            columnCount: t.columns.length,
            columns: t.columns,
          };
        })
      );

      const preview: TablePreviewCard = {
        id: makeShortId('tbl'),
        table: targetTable || 'public.*',
        title: targetTable ? `Schema: public.${targetTable}` : `Supabase Public Schema (${enriched.length} tables)`,
        columns: targetTable ? ['name', 'type', 'nullable'] : ['tableName', 'rowCount', 'columnCount'],
        rows: targetTable
          ? (enriched[0]?.columns || []).slice(0, 50)
          : enriched.slice(0, 50).map((t) => ({
              tableName: t.tableName,
              rowCount: t.rowCount ?? '—',
              columnCount: t.columnCount || '—',
            })),
        totalCount: targetTable ? (enriched[0]?.columns || []).length : enriched.length,
        returnedCount: targetTable ? Math.min(50, (enriched[0]?.columns || []).length) : Math.min(50, enriched.length),
        source,
        redactedFields: [],
        querySummary: source === 'rpc_schema' ? 'admin_inspect_public_schema RPC' : 'CraftoLearn public allowlist',
      };
      ctx.tablePreviews?.push(preview);

      return {
        tier: 1,
        ok: true,
        summary: `Inspected ${enriched.length} public table(s) via ${source === 'rpc_schema' ? 'live RPC' : 'allowlist fallback'}.`,
        data: {
          source,
          tableCount: enriched.length,
          tables: enriched,
          tablePreview: preview,
        },
      };
    }

    if (toolName === 'query_supabase_table') {
      const table = s(args.table, 64);
      if (!isValidPublicTableName(table)) {
        return {
          tier: 1,
          ok: false,
          summary: `Blocked: "${table}" is not an allowed public table name.`,
          data: { error: 'Restricted or invalid table name. Only public schema tables are allowed.' },
        };
      }

      const { tables } = await resolvePublicSchema(supabase);
      const allowedSet = new Set(tables.map((t) => t.tableName.toLowerCase()));
      if (!allowedSet.has(table.toLowerCase())) {
        return {
          tier: 1,
          ok: false,
          summary: `Blocked: table "${table}" is not in the live/fallback public schema allowlist.`,
          data: { error: 'Table not allowlisted.', allowedTables: Array.from(allowedSet).slice(0, 40) },
        };
      }

      // Sanitize select columns
      let selectExpr = '*';
      if (typeof args.select === 'string' && args.select.trim() && args.select.trim() !== '*') {
        const cols = args.select
          .split(',')
          .map((c: string) => c.trim())
          .filter((c: string) => SAFE_IDENT_RE.test(c));
        if (cols.length === 0) {
          return { tier: 1, ok: false, summary: 'Invalid select column list.', data: { error: 'Invalid select columns.' } };
        }
        selectExpr = cols.slice(0, 25).join(',');
      }

      const limit = Math.min(50, Math.max(1, nonNegInt(args.limit, 20, 50)));
      const offset = nonNegInt(args.offset, 0, 5000);
      const countOnly = Boolean(args.countOnly);

      let query = supabase
        .from(table)
        .select(selectExpr, countOnly ? { count: 'exact', head: true } : { count: 'exact' });

      const appliedFilters: string[] = [];
      if (Array.isArray(args.filters)) {
        for (const f of args.filters.slice(0, 8)) {
          const col = s(f?.column, 64);
          const op = s(f?.op, 12).toLowerCase();
          if (!SAFE_IDENT_RE.test(col) || !VALID_FILTER_OPS.has(op)) {
            return {
              tier: 1,
              ok: false,
              summary: `Invalid filter (${col} ${op}).`,
              data: { error: 'Unsupported column identifier or filter operator.' },
            };
          }
          const val = f?.value;
          if (op === 'eq') query = query.eq(col, val);
          else if (op === 'neq') query = query.neq(col, val);
          else if (op === 'gt') query = query.gt(col, val);
          else if (op === 'gte') query = query.gte(col, val);
          else if (op === 'lt') query = query.lt(col, val);
          else if (op === 'lte') query = query.lte(col, val);
          else if (op === 'ilike') query = query.ilike(col, `%${s(val, 120)}%`);
          else if (op === 'is') query = query.is(col, val === null || val === 'null' ? null : Boolean(val));
          else if (op === 'in' && Array.isArray(val)) query = query.in(col, val.slice(0, 30));
          appliedFilters.push(`${col} ${op} ${JSON.stringify(val)}`);
        }
      }

      if (typeof args.orderBy === 'string' && args.orderBy.trim()) {
        const orderCol = s(args.orderBy, 64);
        if (!SAFE_IDENT_RE.test(orderCol)) {
          return { tier: 1, ok: false, summary: 'Invalid orderBy column.', data: { error: 'Invalid orderBy.' } };
        }
        if (typeof query.order === 'function') {
          query = query.order(orderCol, { ascending: Boolean(args.ascending) });
        }
      }

      if (!countOnly) {
        if (typeof query.range === 'function') {
          query = query.range(offset, offset + limit - 1);
        } else if (typeof query.limit === 'function') {
          query = query.limit(limit);
        }
      }

      const { data: rawRows, error, count } = await query;
      if (error) {
        if (isSupabaseMissingTableError(error)) {
          return {
            tier: 1,
            ok: false,
            summary: `Table "public.${table}" does not exist in this database yet.`,
            data: { error: error.message },
          };
        }
        throw error;
      }

      if (countOnly) {
        const total = typeof count === 'number' ? count : 0;
        const preview: TablePreviewCard = {
          id: makeShortId('tbl'),
          table,
          title: `Count: public.${table}`,
          columns: ['table', 'rowCount'],
          rows: [{ table, rowCount: total }],
          totalCount: total,
          returnedCount: 1,
          source: 'live_query',
          redactedFields: [],
          querySummary: appliedFilters.join(' AND ') || 'COUNT(*)',
        };
        ctx.tablePreviews?.push(preview);
        return {
          tier: 1,
          ok: true,
          summary: `public.${table} has ${total} row(s).`,
          data: { table, countOnly: true, totalCount: total, tablePreview: preview },
        };
      }

      const redactedSet = new Set<string>();
      const rows = (Array.isArray(rawRows) ? rawRows : [])
        .slice(0, limit)
        .map((r: any) => redactSensitiveValue(r, redactedSet));

      const previewRows = rows.slice(0, 20).map((r: any) =>
        r && typeof r === 'object' ? summarizeRowForPreview(r) : { value: r }
      );
      const columns =
        previewRows.length > 0 ? Object.keys(previewRows[0]) : selectExpr === '*' ? [] : selectExpr.split(',');
      const totalCount = typeof count === 'number' ? count : rows.length;
      const redactedFields = Array.from(redactedSet);

      const preview: TablePreviewCard = {
        id: makeShortId('tbl'),
        table,
        title: `public.${table}`,
        columns,
        rows: previewRows,
        totalCount,
        returnedCount: rows.length,
        source: 'live_query',
        redactedFields,
        querySummary: appliedFilters.join(' AND ') || `LIMIT ${limit}`,
      };
      ctx.tablePreviews?.push(preview);

      return {
        tier: 1,
        ok: true,
        summary: `Queried public.${table}: returned ${rows.length} of ${totalCount} row(s)${redactedFields.length > 0 ? ` (redacted: ${redactedFields.join(', ')})` : ''}.`,
        data: {
          table,
          totalCount,
          returnedCount: rows.length,
          redactedFields,
          rows,
          tablePreview: preview,
        },
      };
    }

    if (toolName === 'get_entity_full_record') {
      const table = s(args.table, 64);
      const idOrSlug = s(args.idOrSlug, 160);
      if (!isValidPublicTableName(table) || !idOrSlug) {
        return { tier: 1, ok: false, summary: 'Valid public table and idOrSlug are required.', data: { error: 'Invalid input.' } };
      }
      const { tables } = await resolvePublicSchema(supabase);
      if (!new Set(tables.map((t) => t.tableName.toLowerCase())).has(table.toLowerCase())) {
        return { tier: 1, ok: false, summary: `Blocked: table "${table}" is not allowlisted.`, data: { error: 'Table not allowed.' } };
      }

      let found: any = null;
      const byId = await supabase.from(table).select('*').eq('id', idOrSlug).maybeSingle();
      if (!byId.error && byId.data) {
        found = byId.data;
      } else {
        for (const col of ['slug', 'code', 'certificate_id', 'order_number', 'email']) {
          const alt = await supabase.from(table).select('*').eq(col, idOrSlug).maybeSingle();
          if (!alt.error && alt.data) {
            found = alt.data;
            break;
          }
        }
      }

      if (!found) {
        return { tier: 1, ok: false, summary: `Record "${idOrSlug}" not found in public.${table}.`, data: { error: 'Not found' } };
      }

      const redactedSet = new Set<string>();
      const safeRecord = redactSensitiveValue(found, redactedSet);
      return {
        tier: 1,
        ok: true,
        summary: `Fetched record "${idOrSlug}" from public.${table}.`,
        data: {
          table,
          record: safeRecord,
          redactedFields: Array.from(redactedSet),
        },
      };
    }

    if (toolName === 'list_submissions_and_certificates') {
      const statusFilter = s(args.status || 'all', 24).toLowerCase();
      const limit = Math.min(50, Math.max(1, nonNegInt(args.limit, 20, 50)));

      let submissions: any[] = [];
      try {
        const rawSubs = await listAdminSubmissions({ supabase, status: statusFilter });
        submissions = (Array.isArray(rawSubs) ? rawSubs : []).slice(0, limit).map((sub: any) => ({
          id: sub.id,
          projectSlug: sub.projectSlug,
          projectTitle: sub.projectTitle,
          studentName: sub.studentName,
          studentEmail: sub.studentEmail,
          status: sub.status,
          buildNote: sub.buildNote,
          hoursRemaining: sub.hoursRemaining,
          photoExpiresAt: sub.photoExpiresAt,
          photoPurgedAt: sub.photoPurgedAt,
          hasActivePhoto: Boolean(sub.photoSignedUrl || (sub.photoExpiresAt && !sub.photoPurgedAt && (sub.hoursRemaining ?? 1) > 0)),
          certificateId: sub.certificateId,
          reviewNote: sub.reviewNote,
          submittedAt: sub.submittedAt,
        }));
      } catch {
        const rows = await safeSelectTable(supabase, 'submissions', '*', limit, true);
        submissions = rows.map((r: any) => ({
          id: r.id,
          projectSlug: r.project_slug || r.data?.projectSlug || r.project_id,
          projectTitle: r.data?.projectTitle || r.project_slug || 'Kit',
          studentName: r.data?.studentName || 'Student Maker',
          status: r.status || r.data?.status || 'pending',
          certificateId: r.data?.certificateId || null,
          submittedAt: r.created_at || r.data?.submittedAt || '',
        }));
      }

      const certRows = await safeSelectTable(supabase, 'certificates', 'id,certificate_id,status,data,created_at', limit, true);
      const certificates = certRows.map((c: any) =>
        sanitizePublicCertificate(c.certificate_id || c.id, {
          ...(c.data || {}),
          status: c.status || c.data?.status || 'active',
          createdAt: c.created_at,
        })
      );

      const pendingCount = submissions.filter((x) => x.status === 'pending').length;
      const preview: TablePreviewCard = {
        id: makeShortId('tbl'),
        table: 'submissions',
        title: `Build Submissions (${pendingCount} pending)`,
        columns: ['id', 'studentName', 'projectSlug', 'status', 'hoursRemaining', 'certificateId'],
        rows: submissions.slice(0, 15).map((x) => ({
          id: String(x.id).slice(0, 18),
          studentName: x.studentName,
          projectSlug: x.projectSlug,
          status: x.status,
          hoursRemaining: x.hoursRemaining != null ? `${x.hoursRemaining}h` : '—',
          certificateId: x.certificateId || '—',
        })),
        totalCount: submissions.length,
        returnedCount: Math.min(15, submissions.length),
        source: 'live_query',
        redactedFields: [],
        querySummary: `status=${statusFilter} · ${certificates.length} cert(s)`,
      };
      ctx.tablePreviews?.push(preview);

      return {
        tier: 1,
        ok: true,
        summary: `Loaded ${submissions.length} build submission(s) (${pendingCount} pending) and ${certificates.length} certificate(s).`,
        data: {
          submissionsCount: submissions.length,
          pendingSubmissionsCount: pendingCount,
          submissions,
          certificatesCount: certificates.length,
          certificates,
          tablePreview: preview,
        },
      };
    }

    if (toolName === 'lookup_customer_360') {
      const q = s(args.query, 160).toLowerCase();
      if (!q) {
        return { tier: 1, ok: false, summary: 'Customer email, name, or user ID is required.', data: { error: 'query required' } };
      }

      const [users, profiles, orders, entitlements, progress, submissions, certificates, addresses] = await Promise.all([
        safeSelectTable(supabase, 'users', 'id,email,role,data,created_at', 300, true),
        safeSelectTable(supabase, 'profiles', '*', 300, true),
        safeSelectTable(supabase, 'orders', '*', 300, true),
        safeSelectTable(supabase, 'user_entitlements', '*', 300, true),
        safeSelectTable(supabase, 'user_progress', '*', 300, true),
        safeSelectTable(supabase, 'submissions', '*', 200, true),
        safeSelectTable(supabase, 'certificates', 'id,certificate_id,user_id,status,data,created_at', 200, true),
        safeSelectTable(supabase, 'user_addresses', 'id,user_id,city,state,pincode,is_default', 300, true),
      ]);

      const matchedUser =
        users.find((u) =>
          `${u.id || ''} ${u.email || ''} ${u.data?.name || ''} ${u.data?.displayName || ''}`.toLowerCase().includes(q)
        ) ||
        profiles.find((p) =>
          `${p.id || ''} ${p.email || ''} ${p.full_name || ''} ${p.name || ''}`.toLowerCase().includes(q)
        );

      const userId = matchedUser ? String(matchedUser.id) : '';
      const userEmail = String(matchedUser?.email || (q.includes('@') ? q : '')).toLowerCase();

      const customerOrders = orders.filter(
        (o) =>
          (userId && String(o.user_id || '') === userId) ||
          (userEmail && String(o.customer_email || o.data?.customerEmail || '').toLowerCase() === userEmail)
      );
      const totalSpentInr = customerOrders.reduce((sum, o) => {
        const pay = String(o.payment_status || o.data?.paymentStatus || '').toLowerCase();
        if (pay === 'paid' || pay === 'verified' || pay === 'succeeded') {
          return sum + posNum(o.total_amount ?? o.data?.totalAmount ?? 0, 0);
        }
        return sum;
      }, 0);

      const customerEntitlements = userId
        ? entitlements.filter((e) => String(e.user_id || '') === userId)
        : [];
      const customerProgress = userId
        ? progress.filter((p) => String(p.user_id || '') === userId)
        : [];
      const customerSubmissions = userId
        ? submissions.filter((sub) => String(sub.user_id || '') === userId)
        : [];
      const customerCertificates = userId
        ? certificates.filter((c) => String(c.user_id || '') === userId)
        : [];
      const customerAddresses = userId
        ? addresses.filter((a) => String(a.user_id || '') === userId).map((a) => ({
            city: a.city || '',
            state: a.state || '',
            pincode: a.pincode ? `${String(a.pincode).slice(0, 3)}***` : '',
            isDefault: Boolean(a.is_default),
          }))
        : [];

      const customerSummary = matchedUser
        ? {
            id: userId,
            email: matchedUser.email || '',
            name: matchedUser.data?.name || matchedUser.data?.displayName || matchedUser.full_name || matchedUser.name || '',
            role: matchedUser.role || 'customer',
            joinedAt: matchedUser.created_at || '',
          }
        : null;

      return {
        tier: 1,
        ok: true,
        summary: customerSummary
          ? `Customer 360 for ${customerSummary.email || customerSummary.id}: ${customerOrders.length} order(s), ₹${Math.round(totalSpentInr)} spent, ${customerEntitlements.length} lab entitlement(s), ${customerCertificates.length} cert(s).`
          : `No user record matched "${q}" (${customerOrders.length} order(s) matched by email).`,
        data: {
          customer: customerSummary,
          totalSpentInr: Math.round(totalSpentInr),
          orders: customerOrders.slice(0, 20).map((o) => ({
            id: o.id,
            orderNumber: o.order_number || o.id,
            paymentStatus: o.payment_status || o.data?.paymentStatus,
            fulfillmentStatus: o.fulfillment_status || o.data?.fulfillmentStatus,
            totalAmount: Number(o.total_amount ?? o.data?.totalAmount ?? 0),
            createdAt: o.created_at,
          })),
          entitlements: customerEntitlements.map((e) => ({
            id: e.id,
            projectId: e.project_id,
            projectSlug: e.data?.projectSlug || e.data?.linkedProjectSlug || null,
            status: e.status || 'active',
          })),
          progressCount: customerProgress.length,
          submissions: customerSubmissions.map((sub) => ({
            id: sub.id,
            projectSlug: sub.project_slug || sub.data?.projectSlug || sub.project_id,
            status: sub.status || sub.data?.status,
            certificateId: sub.data?.certificateId || null,
          })),
          certificates: customerCertificates.map((c) =>
            sanitizePublicCertificate(c.certificate_id || c.id, { ...(c.data || {}), status: c.status })
          ),
          maskedLocations: customerAddresses,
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
      const mergeMode = args.mergeMode === 'replace' ? 'replace' : 'upsert_steps';

      // Normalize incoming V9 curriculumSteps if provided
      const incomingSteps = Array.isArray(args.curriculumSteps) && args.curriculumSteps.length > 0
        ? normalizeCurriculumSteps(args.curriculumSteps)
        : [];

      const existingSteps = resolveProjectCurriculumSteps(existingData);
      let nextSteps: CurriculumStep[] = existingSteps;
      if (incomingSteps.length > 0) {
        if (mergeMode === 'replace') {
          nextSteps = incomingSteps;
        } else {
          const byType = new Map<string, CurriculumStep>();
          for (const st of existingSteps) byType.set(st.stepType, st);
          for (const st of incomingSteps) byType.set(st.stepType, st);
          const orderRank: Record<CurriculumStepType, number> = {
            intro: 1,
            pin_config: 2,
            code: 3,
            testing_viva: 4,
            submission: 5,
          };
          nextSteps = Array.from(byType.values())
            .sort((a, b) => (orderRank[a.stepType] ?? 9) - (orderRank[b.stepType] ?? 9))
            .map((st, idx) => ({ ...st, order: idx + 1 }));
        }
      }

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
        ...(nextSteps.length > 0 ? { curriculumSteps: nextSteps } : {}),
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
        ...(typeof args.submissionPrompt === 'string' && args.submissionPrompt.trim()
          ? { submissionPrompt: s(args.submissionPrompt, 600) }
          : {}),
        needsBenchVerification: true,
        updatedAt: new Date().toISOString(),
      };
      (mergedData as any).guideSteps = normalizeGuideSteps({
        ...mergedData,
        title: target.name || target.data?.name,
        slug: existingData.slug || target.slug,
      });

      const { error: updErr } = await supabase
        .from('projects')
        .update({ data: mergedData })
        .eq('id', syncRes.projectId);
      if (updErr) throw updErr;
      ctx.onInvalidateSeoCache?.();

      const stepCount = nextSteps.length || newModules.length;
      const card: DraftArtifactCard = {
        entityType: 'lab_curriculum',
        id: syncRes.projectId,
        slug: syncRes.slug,
        title: `${target.name || target.data?.name} — Lab Curriculum (${stepCount} step${stepCount === 1 ? '' : 's'})`,
        status: 'draft',
        editorTab: 'learning',
        entityId: syncRes.projectId,
        warnings: [
          'needsBenchVerification: Always bench-test wiring pinouts, ESP32 3.3V vs Arduino 5V logic, and starter code before publishing.',
        ],
        meta: { mergeMode, v9StepsCount: nextSteps.length, modulesCount: mergedData.modules.length },
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Saved ${nextSteps.length} V9 curriculum step(s) / ${newModules.length} module(s) for "${target.name}" (${mergeMode}, needsBenchVerification=true).`,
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
      const catLabel = s(args.categoryName, 80) || 'Project Kits';

      // Resolve optional category_id & existing live spare part slugs for BOM linking
      const [categories, allProducts] = await Promise.all([
        safeSelectTable(supabase, 'categories', 'id,slug,name,data', 100, true),
        safeSelectTable(supabase, 'products', 'id,slug,name,product_type,data', 300, true),
      ]);
      const matchedCategory = categories.find((c) => {
        const cName = String(c.name || c.data?.name || '').toLowerCase();
        const cSlug = String(c.slug || c.data?.slug || '').toLowerCase();
        return cName === catLabel.toLowerCase() || cSlug === slugifyTitle(catLabel);
      });
      const liveSpareParts = allProducts.filter(
        (p) => resolveEffectiveProductType({ ...(p.data || {}), product_type: p.product_type }) === 'part'
      );

      const docData: Record<string, any> = {
        id: productId,
        name,
        slug,
        sku,
        categoryId: matchedCategory?.id || null,
        categoryName: matchedCategory?.name || catLabel,
        category: matchedCategory?.name || catLabel,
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

      // Build BOM items linked to matching live spare part slugs
      const bomItems = (inTheBox.length > 0 ? inTheBox : [`${name} Core Kit Components`]).map((line) => {
        const lowerLine = line.toLowerCase();
        const matchPart = liveSpareParts.find((p) => {
          const pName = String(p.name || p.data?.name || '').toLowerCase();
          return pName && (lowerLine.includes(pName.slice(0, 14)) || pName.includes(lowerLine.slice(0, 14)));
        });
        return {
          partName: line,
          qty: 1,
          ...(matchPart?.slug ? { linkedPartSlug: String(matchPart.slug) } : {}),
        };
      });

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

      const pinConfigs = Array.isArray(args.pinConfigs) && args.pinConfigs.length > 0
        ? args.pinConfigs.slice(0, 25).map((p: any) => ({
            fromComponent: s(p?.fromComponent || 'Sensor/Module', 80),
            fromPin: s(p?.fromPin || 'VCC/SIG', 40),
            toBoard: s(p?.toBoard || 'Controller Board', 80),
            toPin: s(p?.toPin || 'D2 / GPIO4', 40),
            ...(s(p?.wireColor, 30) ? { wireColor: s(p.wireColor, 30) } : {}),
            voltageWarning:
              s(p?.voltageWarning, 200) ||
              'Verify logic voltage: ESP32 = 3.3V max GPIO, Arduino Uno/Nano = 5V.',
          }))
        : [
            {
              fromComponent: 'Primary Sensor Module',
              fromPin: 'VCC',
              toBoard: 'Controller Board',
              toPin: '5V / 3.3V (match datasheet)',
              wireColor: 'Red',
              voltageWarning: 'ESP32 GPIOs are 3.3V only — never feed 5V signal pins directly.',
            },
            {
              fromComponent: 'Primary Sensor Module',
              fromPin: 'GND',
              toBoard: 'Controller Board',
              toPin: 'GND',
              wireColor: 'Black',
              voltageWarning: 'Mandatory common ground reference.',
            },
          ];

      const codeLanguage = ['arduino', 'cpp', 'micropython'].includes(String(args.codeLanguage || '').toLowerCase())
        ? String(args.codeLanguage).toLowerCase()
        : 'arduino';
      const starterCode =
        s(args.starterCode, 12_000) ||
        `// CraftoLearn — ${name} Starter Sketch (Bench-verify pins before publishing)\nvoid setup() {\n  Serial.begin(9600);\n  Serial.println("CraftoLearn Digital Lab Ready");\n}\n\nvoid loop() {\n  delay(500);\n}`;
      const vivaQuestions = buildFiveStepVivaFallback(name, args.vivaQuestions);
      const submissionPrompt =
        s(args.submissionPrompt, 600) ||
        'Upload 1 clear, bright photo of your wired, working build (JPEG/PNG/WebP, max 1.5 MB). Photos are auto-deleted from private storage 5 days after upload.';

      // Always populate ALL 5 V9 curriculumSteps[]
      const defaultFiveSteps: CurriculumStep[] = [
        {
          id: makeShortId('step-intro'),
          order: 1,
          stepType: 'intro',
          title: 'Introduction & Bill of Materials',
          estimatedMinutes: 10,
          contentMarkdown: s(args.shortDescription || args.description, 1500) || `Welcome to the **${name}** Digital Lab. Check every included item before wiring.`,
          bomItems,
        },
        {
          id: makeShortId('step-pin'),
          order: 2,
          stepType: 'pin_config',
          title: 'Pin Configuration & Voltage Safety',
          estimatedMinutes: 25,
          contentMarkdown: `${wiringNotes.map((w) => `- ${w}`).join('\n')}\n\n*Bench Verification Required: confirm exact pin labels before publishing.*`,
          pinConfigs,
        },
        {
          id: makeShortId('step-code'),
          order: 3,
          stepType: 'code',
          title: 'Firmware & Code Upload',
          estimatedMinutes: 20,
          contentMarkdown: 'Select the correct board and COM port in Arduino IDE (or Thonny for MicroPython), flash the sketch, and verify output on Serial Monitor.',
          codeLanguage: codeLanguage as any,
          codeSnippet: starterCode,
        },
        {
          id: makeShortId('step-viva'),
          order: 4,
          stepType: 'testing_viva',
          title: 'Testing, Troubleshooting & Viva Prep',
          estimatedMinutes: 15,
          contentMarkdown: s(args.testingInstructions, 2000) || 'Power on over USB on a dry, non-conductive desk. Check Serial readings and practice the 5 viva questions below.',
          vivaQuestions,
        },
        {
          id: makeShortId('step-submit'),
          order: 5,
          stepType: 'submission',
          title: 'Final Build Photo Submission',
          estimatedMinutes: 10,
          contentMarkdown: 'Upload a clear photo of your completed hardware build to receive mentor review and your verified dual-signature CraftoLearn certificate.',
          submissionPrompt,
        },
      ];

      const v9CurriculumSteps =
        Array.isArray(args.curriculumSteps) && args.curriculumSteps.length > 0
          ? normalizeCurriculumSteps(args.curriculumSteps)
          : normalizeCurriculumSteps(defaultFiveSteps);

      // Ensure all 5 canonical V9 step types are present
      const presentTypes = new Set(v9CurriculumSteps.map((st) => st.stepType));
      for (const fallbackStep of defaultFiveSteps) {
        if (!presentTypes.has(fallbackStep.stepType)) {
          v9CurriculumSteps.push(fallbackStep);
        }
      }
      const orderRank: Record<CurriculumStepType, number> = {
        intro: 1,
        pin_config: 2,
        code: 3,
        testing_viva: 4,
        submission: 5,
      };
      const finalCurriculumSteps = v9CurriculumSteps
        .sort((a, b) => (orderRank[a.stepType] ?? 9) - (orderRank[b.stepType] ?? 9))
        .map((st, idx) => ({ ...st, order: idx + 1 }));

      const rawModules = Array.isArray(args.modules) ? args.modules : [];
      const labModules = (
        rawModules.length > 0
          ? rawModules.slice(0, 20)
          : finalCurriculumSteps.map((st) => ({
              id: st.id,
              title: st.title,
              description: st.contentMarkdown.slice(0, 180),
              content: st.contentMarkdown,
              type: st.stepType,
              order: st.order,
            }))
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
            curriculumSteps: finalCurriculumSteps,
            modules: labModules,
            wiringNotes,
            code: starterCode,
            testingInstructions: s(args.testingInstructions, 3000) || (projRow.data?.testingInstructions || ''),
            troubleshooting: Array.isArray(args.troubleshooting) ? args.troubleshooting.slice(0, 20) : [],
            vivaQuestions,
            safetyNotes,
            submissionPrompt,
            needsBenchVerification: true,
            updatedAt: nowIso,
          };
          (mergedData as any).guideSteps = normalizeGuideSteps({
            ...mergedData,
            title: name,
            slug: projRow.slug || projRow.data?.slug || '',
          });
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
        title: `${name} (+ ${finalCurriculumSteps.length}-Step V9 Lab)`,
        sku,
        price,
        mrp,
        status: 'draft',
        editorTab: 'projects',
        entityId: projectId || productId,
        warnings,
        meta: {
          projectId,
          curriculumStepsCount: finalCurriculumSteps.length,
          moduleCount: labModules.length,
          needsBenchVerification: true,
        },
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Drafted complete Project Kit "${name}" (${sku}, ₹${price}, status=draft) + synced V9 5-step Digital Lab (needsBenchVerification=true).`,
        data: { draft: card, curriculumSteps: finalCurriculumSteps.map((st) => ({ order: st.order, stepType: st.stepType, title: st.title })) },
      };
    }

    if (toolName === 'draft_category') {
      const name = s(args.name, 80);
      if (!name) {
        return { tier: 2, ok: false, summary: 'Category name is required.', data: { error: 'name required' } };
      }
      const slug = slugifyTitle(s(args.slug, 80) || name);
      if (!slug) {
        return { tier: 2, ok: false, summary: 'Could not derive a valid SEO slug.', data: { error: 'invalid slug' } };
      }

      const existingCats = await safeSelectTable(supabase, 'categories', 'id,slug,name', 200, true);
      if (existingCats.some((c) => String(c.slug || '').toLowerCase() === slug.toLowerCase())) {
        return {
          tier: 2,
          ok: false,
          summary: `Category slug "${slug}" already exists.`,
          data: { error: 'Slug already exists.' },
        };
      }

      const id = makeShortId('cat');
      const nowIso = new Date().toISOString();
      const sortOrder = nonNegInt(args.sortOrder, existingCats.length + 1, 999);
      const docData = {
        id,
        name,
        slug,
        description: s(args.description, 400),
        sortOrder,
        active: false,
        status: 'draft',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const cols = STORE_POLICIES.categories.toColumns!(id, docData);
      const { error } = await supabase.from('categories').insert({ id, ...cols });
      if (error) throw error;
      ctx.onInvalidateSeoCache?.();

      const card: DraftArtifactCard = {
        entityType: 'category',
        id,
        slug,
        title: name,
        status: 'draft',
        editorTab: 'categories',
        entityId: id,
        warnings: ['Category saved as draft/inactive — review and enable in Categories before listing.'],
      };
      ctx.createdDrafts.push(card);

      return {
        tier: 2,
        ok: true,
        summary: `Drafted category "${name}" (slug: ${slug}, inactive/draft).`,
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

    if (toolName === 'propose_update_lab_section') {
      const target = await findProductByIdOrSlug(supabase, args.productIdOrSlug, ctx.lastToolContext);
      if (!target) {
        return { tier: 3, ok: false, summary: `Project kit "${args.productIdOrSlug}" not found.`, data: { error: 'Not found' } };
      }
      const pType = resolveEffectiveProductType({ ...(target.data || {}), product_type: target.product_type });
      if (pType !== 'kit') {
        return {
          tier: 3,
          ok: false,
          summary: `Blocked: "${target.name}" is a Spare Part (product_type='part') and has no Digital Lab.`,
          data: { error: 'Spare parts never unlock Digital Labs.' },
        };
      }
      const stepType = s(args.stepType, 32) as CurriculumStepType;
      if (!['intro', 'pin_config', 'code', 'testing_viva', 'submission'].includes(stepType)) {
        return { tier: 3, ok: false, summary: 'Invalid V9 stepType.', data: { error: 'Invalid stepType' } };
      }
      const rawUpdated = args.updatedStep && typeof args.updatedStep === 'object' ? args.updatedStep : null;
      if (!rawUpdated) {
        return { tier: 3, ok: false, summary: 'updatedStep object is required.', data: { error: 'Missing updatedStep' } };
      }

      const syncRes = await syncProductKitToProject(supabase, target);
      const { data: projRow } = await supabase
        .from('projects')
        .select('*')
        .eq('id', syncRes.projectId)
        .maybeSingle();
      const existingSteps = resolveProjectCurriculumSteps(projRow?.data || {});
      const prevStep = existingSteps.find((st) => st.stepType === stepType);
      const [normalizedNext] = normalizeCurriculumSteps([{ ...prevStep, ...rawUpdated, stepType }]);
      if (!normalizedNext) {
        return { tier: 3, ok: false, summary: 'Could not normalize updated V9 lab step.', data: { error: 'Invalid step payload' } };
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'update_lab_section',
          payload: {
            projectId: syncRes.projectId,
            productId: target.id,
            stepType,
            step: normalizedNext,
          },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'update_lab_section',
        title: `Update Lab Step (${stepType}) · ${target.name}`,
        summary: `Replaces the "${stepType}" step in the V9 Digital Lab curriculum.`,
        before: {
          title: prevStep?.title || '(missing)',
          estimatedMinutes: prevStep?.estimatedMinutes ?? null,
          contentChars: prevStep?.contentMarkdown?.length ?? 0,
        },
        after: {
          title: normalizedNext.title,
          estimatedMinutes: normalizedNext.estimatedMinutes,
          contentChars: normalizedNext.contentMarkdown.length,
        },
        warnings: ['Bench-verify wiring pinouts, 3.3V/5V logic levels, and code snippets before publishing.'],
        expiresAt,
        targetAdminTab: 'learning',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared V9 lab step update proposal for "${target.name}" (${stepType}).`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_review_submission') {
      const submissionId = s(args.submissionId, 120);
      const action = args.action === 'reject' ? 'reject' : args.action === 'approve' ? 'approve' : '';
      const note = s(args.note, 500);
      if (!submissionId || !action) {
        return { tier: 3, ok: false, summary: 'submissionId and action ("approve" | "reject") are required.', data: { error: 'Invalid input' } };
      }
      if (action === 'reject' && !note) {
        return { tier: 3, ok: false, summary: 'A mentor note is required when rejecting a submission.', data: { error: 'note required for reject' } };
      }

      const { data: subRow } = await supabase.from('submissions').select('*').eq('id', submissionId).maybeSingle();
      if (!subRow) {
        return { tier: 3, ok: false, summary: `Submission "${submissionId}" not found.`, data: { error: 'Not found' } };
      }
      const prevStatus = String(subRow.status || subRow.data?.status || 'pending');
      const projectTitle = String(subRow.data?.projectTitle || subRow.project_slug || subRow.project_id || 'Project Kit');

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'review_submission',
          payload: { submissionId, action, note },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'review_submission',
        title: `${action === 'approve' ? 'Approve' : 'Reject'} Build Submission · ${projectTitle}`,
        summary: action === 'approve'
          ? 'Approves submission, auto-issues dual-signature CL-CERT-* certificate, and notifies student.'
          : 'Rejects submission with mentor note and prompts student to re-upload build photo.',
        before: {
          status: prevStatus,
          studentName: subRow.data?.studentName || 'Student Maker',
          certificateId: subRow.data?.certificateId || null,
        },
        after: {
          status: action === 'approve' ? 'approved' : 'rejected',
          reviewNote: note || 'Approved! Great hardware build.',
          certificateAction: action === 'approve' ? 'Issue dual-sig CL-CERT-*' : 'None',
        },
        warnings: action === 'approve' ? ['Triggers live certificate issuance and student notification on Confirm.'] : [],
        expiresAt,
        targetAdminTab: 'learning',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared ${action} proposal for submission ${submissionId}.`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_manage_certificate') {
      const action = args.action === 'revoke' ? 'revoke' : args.action === 'issue' ? 'issue' : '';
      if (!action) {
        return { tier: 3, ok: false, summary: 'action must be "issue" or "revoke".', data: { error: 'Invalid action' } };
      }

      if (action === 'revoke') {
        const certificateId = s(args.certificateId, 80).toUpperCase();
        if (!certificateId) {
          return { tier: 3, ok: false, summary: 'certificateId is required to revoke.', data: { error: 'Missing certificateId' } };
        }
        const reason = s(args.reason, 300) || 'Revoked by administrator';
        const { token, expiresAt } = signAdminActionToken(
          {
            adminUserId: ctx.adminUser.uid,
            actionType: 'manage_certificate',
            payload: { action: 'revoke', certificateId, reason },
          },
          ctx.actionSecret
        );
        const proposal: PendingActionProposal = {
          actionToken: token,
          actionType: 'manage_certificate',
          title: `Revoke Certificate ${certificateId}`,
          summary: `Marks public certificate ${certificateId} as revoked on /verify-certificate.`,
          before: { certificateId, status: 'active' },
          after: { certificateId, status: 'revoked', reason },
          warnings: ['Public verification links will immediately display this certificate as REVOKED.'],
          expiresAt,
          targetAdminTab: 'certificates',
        };
        ctx.pendingActions.push(proposal);
        return { tier: 3, ok: true, summary: `Prepared revoke proposal for ${certificateId}.`, data: { awaitingConfirmation: true, proposal } };
      }

      // Issue path
      const userId = s(args.userId, 120);
      const recipientName = s(args.recipientName, 120);
      const projectTitle = s(args.projectTitle, 160);
      const projectId = s(args.projectId || args.projectSlug, 120);
      if (!userId || !recipientName || !projectTitle || !projectId) {
        return { tier: 3, ok: false, summary: 'userId, recipientName, projectId/projectSlug, and projectTitle are required to issue.', data: { error: 'Missing fields' } };
      }
      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'manage_certificate',
          payload: {
            action: 'issue',
            userId,
            recipientName,
            recipientEmail: s(args.recipientEmail, 160),
            projectId,
            projectSlug: s(args.projectSlug || projectId, 120),
            projectTitle,
          },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'manage_certificate',
        title: `Issue Certificate · ${recipientName}`,
        summary: `Issues a verified dual-signature CL-CERT-* certificate for "${projectTitle}".`,
        before: { recipientName, projectTitle, certificate: 'None' },
        after: { recipientName, projectTitle, certificate: 'Issue new CL-CERT-* (active)' },
        warnings: [],
        expiresAt,
        targetAdminTab: 'certificates',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared certificate issuance proposal for ${recipientName}.`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_grant_lab_entitlement') {
      const userQuery = s(args.userEmailOrId, 160);
      const projectSlug = s(args.projectSlug, 160);
      const reason = s(args.reason, 300);
      if (!userQuery || !projectSlug || !reason) {
        return { tier: 3, ok: false, summary: 'userEmailOrId, projectSlug, and reason are required.', data: { error: 'Missing fields' } };
      }

      // Strictly verify target is a Kit (never a Spare Part!)
      const prodMatch = await findProductByIdOrSlug(supabase, projectSlug, ctx.lastToolContext);
      if (prodMatch) {
        const pType = resolveEffectiveProductType({ ...(prodMatch.data || {}), product_type: prodMatch.product_type });
        if (pType === 'part') {
          return {
            tier: 3,
            ok: false,
            summary: `Blocked: "${prodMatch.name}" is a Spare Part (product_type='part'). Digital Lab entitlements are strictly Kit-only.`,
            data: { error: 'Spare parts never unlock Digital Labs.' },
          };
        }
      }

      const { data: projRow } = await supabase.from('projects').select('id,slug,title,data').eq('slug', projectSlug).maybeSingle();
      if (!projRow && !prodMatch) {
        return { tier: 3, ok: false, summary: `Kit / Digital Lab "${projectSlug}" not found.`, data: { error: 'Project not found.' } };
      }
      if (projRow && String(projRow?.data?.product_type || projRow?.data?.productType || '').toLowerCase() === 'part') {
        return {
          tier: 3,
          ok: false,
          summary: `Blocked: "${projectSlug}" is marked as a Spare Part and cannot grant Digital Lab access.`,
          data: { error: 'Spare parts never unlock Digital Labs.' },
        };
      }

      const users = await safeSelectTable(supabase, 'users', 'id,email,data', 300, true);
      const targetUser = users.find(
        (u) => String(u.id) === userQuery || String(u.email || '').toLowerCase() === userQuery.toLowerCase()
      );
      if (!targetUser) {
        return { tier: 3, ok: false, summary: `User "${userQuery}" not found in public.users.`, data: { error: 'User not found.' } };
      }

      const resolvedProjectId = String(projRow?.id || prodMatch?.data?.projectId || prodMatch?.id || projectSlug);
      const resolvedSlug = String(projRow?.slug || prodMatch?.data?.linkedProjectSlug || prodMatch?.slug || projectSlug);
      const resolvedTitle = String(projRow?.title || prodMatch?.name || resolvedSlug);

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'grant_lab_entitlement',
          payload: {
            userId: String(targetUser.id),
            userEmail: String(targetUser.email || ''),
            projectId: resolvedProjectId,
            projectSlug: resolvedSlug,
            projectTitle: resolvedTitle,
            reason,
          },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'grant_lab_entitlement',
        title: `Grant Digital Lab Access · ${resolvedTitle}`,
        summary: `Grants Kit-only Digital Lab entitlement to ${targetUser.email || targetUser.id}.`,
        before: { user: targetUser.email || targetUser.id, labAccess: 'Not granted' },
        after: { user: targetUser.email || targetUser.id, labAccess: `Granted (${resolvedSlug})`, reason },
        warnings: ['Manual grant bypasses paid-order check; verify reason for audit trail.'],
        expiresAt,
        targetAdminTab: 'learning',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared Digital Lab entitlement grant proposal for ${targetUser.email || targetUser.id}.`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'diagnose_user_learn_unlock') {
      const userEmailOrId = s(args.userEmailOrId, 160);
      const orderIdOrSlug = s(args.orderIdOrSlug, 160) || undefined;
      if (!userEmailOrId) {
        return { tier: 1, ok: false, summary: 'userEmailOrId is required.', data: { error: 'Missing userEmailOrId.' } };
      }
      const diag = await diagnoseUserLearnUnlock(supabase, { userEmailOrId, orderIdOrSlug });
      const summary = !diag.userFound
        ? `User "${userEmailOrId}" not found in public.users.`
        : `Diagnosed ${diag.userEmail || diag.userId}: ${diag.unlockedSlugs.length} unlocked kit(s), ${diag.orders.length} order(s). ${diag.rootCauses[0] || ''}`;
      return { tier: 1, ok: true, summary: summary.slice(0, 300), data: diag as unknown as Record<string, any> };
    }

    if (toolName === 'propose_repair_order_entitlements') {
      const orderId = s(args.orderId, 120);
      if (!orderId) {
        return { tier: 3, ok: false, summary: 'orderId is required.', data: { error: 'Missing orderId.' } };
      }
      const { data: orderRow } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
      if (!orderRow) {
        return { tier: 3, ok: false, summary: `Order "${orderId}" not found.`, data: { error: 'Order not found.' } };
      }
      const ordData = orderRow.data && typeof orderRow.data === 'object' ? orderRow.data : {};
      const paymentStatus = String(orderRow.payment_status || ordData.paymentStatus || 'pending').toLowerCase();
      const orderStatus = String(orderRow.order_status || ordData.orderStatus || 'pending').toLowerCase();
      const isPaid =
        orderStatus !== 'cancelled' &&
        (['paid', 'verified'].includes(paymentStatus) ||
          ['paid', 'confirmed', 'packed', 'shipped', 'delivered'].includes(orderStatus));
      if (!isPaid) {
        return {
          tier: 3,
          ok: false,
          summary: `Blocked: Order "${orderId}" is not paid/confirmed (paymentStatus=${paymentStatus}, orderStatus=${orderStatus}).`,
          data: { error: 'Only paid/confirmed orders can repair Learn entitlements.' },
        };
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'repair_order_entitlements',
          payload: { orderId },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'repair_order_entitlements',
        title: `Repair Learn Guide Entitlements · Order ${orderId}`,
        summary: `Re-runs idempotent grantKitEntitlementsForOrder() for paid order ${orderId} (strictly skips spare parts).`,
        before: { orderId, paymentStatus, orderStatus, entitlements: 'Potentially missing or out-of-sync' },
        after: { orderId, action: 'Sync kit items to public.projects & upsert public.user_entitlements' },
        warnings: ['Safe & idempotent. Spare parts (product_type="part") are strictly excluded.'],
        expiresAt,
        targetAdminTab: 'orders',
      };
      ctx.pendingActions.push(proposal);
      return {
        tier: 3,
        ok: true,
        summary: `Prepared entitlement repair proposal for paid order ${orderId}.`,
        data: { awaitingConfirmation: true, proposal },
      };
    }

    if (toolName === 'propose_moderate_review_or_feedback') {
      const entityType = args.entityType === 'review' ? 'review' : 'feedback';
      const table = entityType === 'review' ? 'product_reviews' : 'feedback';
      const id = s(args.id, 120);
      if (!id) {
        return { tier: 3, ok: false, summary: 'id is required.', data: { error: 'Missing id' } };
      }

      const { data: existing } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
      if (!existing) {
        return { tier: 3, ok: false, summary: `${entityType} "${id}" not found.`, data: { error: 'Not found' } };
      }

      const patch: Record<string, any> = {};
      const before: Record<string, any> = {};
      const after: Record<string, any> = {};

      if (typeof args.isApproved === 'boolean') {
        before.isApproved = existing.is_approved !== false;
        after.isApproved = args.isApproved;
        patch.isApproved = args.isApproved;
      }
      if (typeof args.status === 'string' && s(args.status, 40)) {
        before.status = existing.data?.status || 'open';
        after.status = s(args.status, 40);
        patch.status = after.status;
      }
      if (typeof args.adminReply === 'string') {
        before.adminReply = s(existing.data?.adminReply || existing.admin_reply, 120);
        after.adminReply = s(args.adminReply, 800);
        patch.adminReply = after.adminReply;
      }
      if (Object.keys(patch).length === 0) {
        return { tier: 3, ok: false, summary: 'Provide isApproved, status, or adminReply.', data: { error: 'No fields' } };
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'moderate_review_or_feedback',
          payload: { entityType, table, id, patch },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'moderate_review_or_feedback',
        title: `Moderate ${entityType === 'review' ? 'Product Review' : 'Feedback'} (${id})`,
        summary: `Updates ${Object.keys(after).join(', ')}.`,
        before,
        after,
        warnings: [],
        expiresAt,
        targetAdminTab: 'community-ops',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared moderation proposal for ${entityType} ${id}.`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'propose_update_storefront_content') {
      const entityType = s(args.entityType, 32);
      const tableMap: Record<string, string> = {
        announcement: 'announcements',
        faq: 'faqs',
        category: 'categories',
        site_content: 'site_content',
      };
      const table = tableMap[entityType];
      const id = s(args.id, 120);
      const rawPatch = args.patch && typeof args.patch === 'object' ? args.patch : null;
      if (!table || !id || !rawPatch) {
        return { tier: 3, ok: false, summary: 'Valid entityType, id, and patch object are required.', data: { error: 'Invalid input' } };
      }

      // Block secret keys inside site_content or any storefront content patch
      const cleanPatch: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawPatch)) {
        if (BLOCKED_SITE_CONTENT_KEY_RE.test(k)) {
          return {
            tier: 3,
            ok: false,
            summary: `Blocked: key "${k}" is sensitive and cannot be modified via storefront content tool.`,
            data: { error: `Sensitive key "${k}" blocked.` },
          };
        }
        if (/url|href|link/i.test(k) && typeof v === 'string' && v.trim()) {
          const safe = sanitizeSafeUrl(v);
          if (!safe) {
            return { tier: 3, ok: false, summary: `Invalid URL scheme for "${k}".`, data: { error: 'Unsafe URL.' } };
          }
          cleanPatch[k] = safe;
        } else {
          cleanPatch[k] = v;
        }
      }
      if (Object.keys(cleanPatch).length === 0) {
        return { tier: 3, ok: false, summary: 'No editable fields provided in patch.', data: { error: 'Empty patch' } };
      }

      const { data: existing } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
      if (!existing) {
        return { tier: 3, ok: false, summary: `${entityType} "${id}" not found.`, data: { error: 'Not found' } };
      }

      const before: Record<string, any> = {};
      const existingData = existing.data && typeof existing.data === 'object' ? existing.data : {};
      for (const k of Object.keys(cleanPatch)) {
        before[k] = existingData[k] ?? existing[k] ?? null;
      }

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'update_storefront_content',
          payload: { entityType, table, id, patch: cleanPatch },
        },
        ctx.actionSecret
      );
      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'update_storefront_content',
        title: `Update ${entityType} (${id})`,
        summary: `Proposes updating ${Object.keys(cleanPatch).join(', ')}.`,
        before,
        after: cleanPatch,
        warnings: ['Live storefront content updates immediately upon Confirm & Apply.'],
        expiresAt,
        targetAdminTab: entityType === 'category' ? 'categories' : 'storefront',
      };
      ctx.pendingActions.push(proposal);
      return { tier: 3, ok: true, summary: `Prepared ${entityType} update proposal for "${id}".`, data: { awaitingConfirmation: true, proposal } };
    }

    if (toolName === 'get_email_activity') {
      const limit = Math.min(50, Math.max(1, nonNegInt(args.limit, 15, 50)));
      const status = await getEmailActivityStatus(supabase, limit);
      const summary = `SMTP ${status.configured ? 'connected' : 'not configured'} (${status.senderEmail}) · Sent today: ${status.sentToday}/${status.dailySoftLimit} soft limit (${status.failedToday} failed) · ${status.recentLogs.length} recent log(s).`;
      return { tier: 1, ok: true, summary, data: status as unknown as Record<string, any> };
    }

    if (toolName === 'propose_send_email') {
      const toEmail = s(args.toEmail, 254).toLowerCase();
      const subject = s(args.subject, 200).replace(/[\r\n]+/g, ' ').trim();
      const bodyText = String(args.bodyText || '').trim().slice(0, 6000);
      const orderId = s(args.orderId, 120) || undefined;
      const reason = s(args.reason, 300) || undefined;

      if (!isValidEmailAddress(toEmail)) {
        return { tier: 3, ok: false, summary: 'Invalid recipient email address.', data: { error: 'Invalid toEmail.' } };
      }
      if (!subject || !bodyText) {
        return { tier: 3, ok: false, summary: 'Both subject and bodyText are required.', data: { error: 'Missing subject or bodyText.' } };
      }

      const cfg = getSmtpConfig();
      const warnings: string[] = [];
      if (!cfg.configured) {
        warnings.push('SMTP_PASS is not configured on the server yet — sending will fail until configured.');
      }
      warnings.push('No email has been sent yet. Review the recipient, subject, and body carefully before clicking Confirm & Apply.');

      const { token, expiresAt } = signAdminActionToken(
        {
          adminUserId: ctx.adminUser.uid,
          actionType: 'send_email',
          payload: { toEmail, subject, bodyText, orderId, reason },
        },
        ctx.actionSecret
      );

      const proposal: PendingActionProposal = {
        actionToken: token,
        actionType: 'send_email',
        title: `Send Email · ${subject.slice(0, 70)}`,
        summary: `Sends a branded CraftoLearn support email from ${cfg.user} to ${toEmail}${orderId ? ` (Order ${orderId})` : ''}.`,
        before: {
          status: 'Draft proposal (NOT sent)',
          from: cfg.user,
          to: toEmail,
        },
        after: {
          from: cfg.user,
          to: toEmail,
          subject,
          preview: bodyText.length > 600 ? `${bodyText.slice(0, 600)}…` : bodyText,
          ...(orderId ? { orderId } : {}),
          ...(reason ? { reason } : {}),
        },
        warnings,
        expiresAt,
        targetAdminTab: 'notifications',
      };
      ctx.pendingActions.push(proposal);
      return {
        tier: 3,
        ok: true,
        summary: `Prepared confirmation-gated email proposal to ${toEmail} (NOT sent yet).`,
        data: { awaitingConfirmation: true, proposal },
      };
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
  sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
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

    if (actionType === 'update_lab_section') {
      const { projectId, stepType, step } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: 'Linked project Digital Lab not found.' };

      const currentSteps = resolveProjectCurriculumSteps(existing.data || {});
      const byType = new Map<string, CurriculumStep>();
      for (const st of currentSteps) byType.set(st.stepType, st);
      byType.set(stepType, step);
      const orderRank: Record<CurriculumStepType, number> = {
        intro: 1,
        pin_config: 2,
        code: 3,
        testing_viva: 4,
        submission: 5,
      };
      const nextSteps = Array.from(byType.values())
        .sort((a, b) => (orderRank[a.stepType] ?? 9) - (orderRank[b.stepType] ?? 9))
        .map((st, idx) => ({ ...st, order: idx + 1 }));

      const nextData = {
        ...(existing.data || {}),
        curriculumSteps: nextSteps,
        ...(stepType === 'code' && step.codeSnippet ? { code: step.codeSnippet } : {}),
        ...(stepType === 'testing_viva' && Array.isArray(step.vivaQuestions) ? { vivaQuestions: step.vivaQuestions } : {}),
        ...(stepType === 'submission' && step.submissionPrompt ? { submissionPrompt: step.submissionPrompt } : {}),
        updatedAt: new Date().toISOString(),
      };
      const { error: updErr } = await supabase
        .from('projects')
        .update({ data: nextData })
        .eq('id', projectId);
      if (updErr) throw updErr;
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Updated V9 Digital Lab "${stepType}" step for "${existing.title || projectId}".`,
        affectedEntity: { type: 'project_lab_step', id: projectId, stepType },
      };
    }

    if (actionType === 'review_submission') {
      const { submissionId, action, note } = payload;
      const result = await reviewSubmission({
        supabase,
        submissionId,
        action,
        note,
        adminUserId: params.adminUser.uid,
        adminName: params.adminUser.email || 'CraftoLearn Review Board',
      });
      return {
        ok: true,
        summary:
          action === 'approve'
            ? `Submission approved! Issued dual-signature certificate ${result.certificate?.certificateId || ''}.`
            : `Submission rejected with mentor note.`,
        affectedEntity: {
          type: 'submission',
          id: submissionId,
          status: result.submission.status,
          certificateId: result.certificate?.certificateId || null,
        },
      };
    }

    if (actionType === 'manage_certificate') {
      if (payload.action === 'revoke') {
        const revoked = await revokeCertificateServer({
          certificateId: payload.certificateId,
          revokedByUid: params.adminUser.uid,
          reason: payload.reason,
          supabaseOverride: supabase,
        });
        return {
          ok: true,
          summary: `Revoked certificate ${revoked.id}.`,
          affectedEntity: { type: 'certificate', id: revoked.id, status: 'revoked' },
        };
      }
      const issued = await issueCertificateServer({
        issuedByUid: params.adminUser.uid,
        studentId: payload.userId,
        studentName: payload.recipientName,
        studentEmail: payload.recipientEmail,
        projectId: payload.projectId,
        projectSlug: payload.projectSlug,
        projectTitle: payload.projectTitle,
        supabaseOverride: supabase,
      });
      return {
        ok: true,
        summary: `Issued dual-signature certificate ${issued.certificateId} for ${issued.studentName}.`,
        affectedEntity: { type: 'certificate', id: issued.certificateId, status: 'active' },
      };
    }

    if (actionType === 'grant_lab_entitlement') {
      const { userId, projectId, projectSlug, projectTitle, reason } = payload;
      const nowIso = new Date().toISOString();
      const id = makeShortId('ent');
      const { error } = await supabase.from('user_entitlements').insert({
        id,
        user_id: userId,
        project_id: projectId,
        status: 'active',
        data: {
          id,
          userId,
          projectId,
          projectSlug,
          linkedProjectSlug: projectSlug,
          projectTitle,
          productType: 'kit',
          product_type: 'kit',
          grantedBy: params.adminUser.uid,
          grantedByEmail: params.adminUser.email || null,
          reason,
          source: 'admin_ai_copilot',
          createdAt: nowIso,
        },
      });
      if (error) throw error;
      return {
        ok: true,
        summary: `Granted Digital Lab access for "${projectTitle}" (${projectSlug}).`,
        affectedEntity: { type: 'user_entitlement', id, userId, projectSlug },
      };
    }

    if (actionType === 'moderate_review_or_feedback') {
      const { table, id, patch, entityType } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from(table)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: `${entityType} no longer exists.` };

      const nextData = {
        ...(existing.data || {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.adminReply !== undefined ? { adminReply: patch.adminReply, repliedAt: new Date().toISOString() } : {}),
        ...(patch.isApproved !== undefined ? { isApproved: Boolean(patch.isApproved) } : {}),
        updatedAt: new Date().toISOString(),
      };
      const updatePayload: Record<string, any> = { data: nextData };
      if (patch.isApproved !== undefined) updatePayload.is_approved = Boolean(patch.isApproved);
      const { error: updErr } = await supabase.from(table).update(updatePayload).eq('id', id);
      if (updErr) throw updErr;
      return {
        ok: true,
        summary: `Updated ${entityType} "${id}".`,
        affectedEntity: { type: entityType, id },
      };
    }

    if (actionType === 'update_storefront_content') {
      const { table, id, patch, entityType } = payload;
      const { data: existing, error: fetchErr } = await supabase
        .from(table)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) return { ok: false, status: 404, error: `${entityType} no longer exists.` };

      const safePatch: Record<string, any> = {};
      for (const [k, v] of Object.entries(patch || {})) {
        if (!BLOCKED_SITE_CONTENT_KEY_RE.test(k)) safePatch[k] = v;
      }

      const nextData = {
        ...(existing.data || {}),
        ...safePatch,
        updatedAt: new Date().toISOString(),
      };
      const rowUpdate: Record<string, any> = { data: nextData };
      if (entityType === 'announcement' && safePatch.active !== undefined) {
        rowUpdate.active = Boolean(safePatch.active);
      }
      if (entityType === 'category' && typeof safePatch.name === 'string') {
        rowUpdate.name = s(safePatch.name, 80);
      }
      const { error: updErr } = await supabase.from(table).update(rowUpdate).eq('id', id);
      if (updErr) throw updErr;
      params.onInvalidateSeoCache?.();
      return {
        ok: true,
        summary: `Updated ${entityType} "${id}" (${Object.keys(safePatch).join(', ')}).`,
        affectedEntity: { type: entityType, id },
      };
    }

    if (actionType === 'repair_order_entitlements') {
      const { orderId } = payload;
      const grantRes = await grantKitEntitlementsForOrder(supabase, String(orderId));
      if (!grantRes.ok && grantRes.grantedSlugs.length === 0) {
        return {
          ok: false,
          status: 400,
          error: grantRes.errors.join('; ') || `Could not repair entitlements for order ${orderId}.`,
        };
      }
      const summary =
        grantRes.grantedSlugs.length > 0
          ? `Repaired entitlements for order ${orderId}: unlocked [${grantRes.grantedSlugs.join(', ')}]${grantRes.skippedParts.length ? ` (skipped ${grantRes.skippedParts.length} spare part(s))` : ''}.`
          : `Order ${orderId} contains no Project Kits to unlock${grantRes.skippedParts.length ? ` (skipped ${grantRes.skippedParts.length} spare part(s))` : ''}.`;
      return {
        ok: true,
        summary,
        affectedEntity: {
          type: 'order_entitlements',
          id: orderId,
          grantedSlugs: grantRes.grantedSlugs,
          skippedParts: grantRes.skippedParts,
        },
      };
    }

    if (actionType === 'send_email') {
      const toEmail = String(payload.toEmail || '').trim().toLowerCase();
      const subject = String(payload.subject || '').replace(/[\r\n]+/g, ' ').trim();
      const bodyText = String(payload.bodyText || '').trim();
      const orderId = payload.orderId ? String(payload.orderId).trim() : undefined;
      const reason = payload.reason ? String(payload.reason).trim() : undefined;

      if (!isValidEmailAddress(toEmail) || !subject || !bodyText) {
        return { ok: false, status: 400, error: 'Invalid email proposal payload.' };
      }

      const bodyHtml = `<div style="margin:0;color:#2E3D33;font-size:14px;line-height:22px;">${escapeHtml(bodyText).replace(/\r?\n/g, '<br/>')}</div>`;
      const html = renderBrandedEmail({
        title: subject,
        preheader: bodyText.slice(0, 120),
        bodyHtml,
        footerNote: orderId
          ? `Sent by CraftoLearn Support regarding order ${orderId}. Reply directly to craftolearn@gmail.com for assistance.`
          : 'Sent by CraftoLearn Support. Reply directly to craftolearn@gmail.com if you need further help.',
      });
      const text = `${bodyText}\n\n—\nCraftoLearn Support · by Origlena\ncraftolearn@gmail.com · https://www.craftolearn.in`;

      const mailer = params.sendEmailFn || sendEmail;
      const mailRes = await mailer({
        to: toEmail,
        subject,
        html,
        text,
        category: 'ai_support',
        source: 'admin_ai',
        triggeredBy: params.adminUser.uid,
        metadata: {
          ...(orderId ? { orderId } : {}),
          ...(reason ? { reason } : {}),
          adminEmail: params.adminUser.email || null,
        },
        supabaseOverride: supabase,
      });

      if (!mailRes.ok) {
        return {
          ok: false,
          status: mailRes.configured ? 502 : 503,
          error: mailRes.error || 'Failed to send email via SMTP.',
        };
      }

      return {
        ok: true,
        summary: `Sent email "${subject}" to ${toEmail} from ${mailRes.fromEmail}.`,
        affectedEntity: {
          type: 'email',
          to: toEmail,
          from: mailRes.fromEmail,
          subject,
          messageId: mailRes.messageId,
          ...(orderId ? { orderId } : {}),
        },
      };
    }

    return { ok: false, status: 400, error: `Unsupported actionType: ${actionType}` };
  } catch (err: any) {
    return { ok: false, status: 500, error: err?.message || 'Failed to apply confirmed action.' };
  }
}
