import crypto from 'node:crypto';
import {
  callLLMWithFailover,
  classifyIntentComplexity,
  FallbackTrailEntry,
  NormalizedMessage,
  ProviderId,
  ProviderSelection,
  ToolChoiceMode,
} from './aiProviders.js';
import {
  ADMIN_AGENT_TOOL_DEFS,
  CatalogIssueItem,
  DraftArtifactCard,
  executeAdminAgentTool,
  LastToolContext,
  PendingActionProposal,
  QuickLinkPill,
  TablePreviewCard,
  ToolTier,
} from './adminAgentTools.js';
import { buildManifestPromptSection } from './agentCapabilityManifest.js';
import { isSupabaseMissingTableError } from './supabaseAdmin.js';

export type PlaybookId =
  | 'morning_ops'
  | 'catalog_audit'
  | 'revenue_insights'
  | 'inspect_db'
  | 'review_submissions'
  | 'draft_kit_v9';
export type GroundingStatus = 'verified_db' | 'draft_created' | 'general_chat';

export interface VerifiedSnapshots {
  catalogAudit?: {
    totalProducts: number;
    totalKits: number;
    totalParts: number;
    totalProjects: number;
    drafts: number;
    issues: CatalogIssueItem[];
    summary: string;
  };
  storeMetrics?: {
    windowDays: number;
    totalRevenueInr: number;
    paidOrders: number;
    pendingOrders: number;
    failedOrders: number;
    aovInr: number;
    kitRevenueInr: number;
    partRevenueInr: number;
    summary: string;
  };
  pendingOps?: {
    pendingManualUtrs: number;
    unmatchedUpiCredits: number;
    ordersToPackAndShip: number;
    lowStockCount: number;
    outOfStockCount: number;
    unreadInquiriesCount: number;
    summary: string;
  };
  tablePreviews?: TablePreviewCard[];
}

export interface AgentTraceStep {
  round: number;
  toolName: string;
  tier: ToolTier;
  ok: boolean;
  summary: string;
  latencyMs: number;
}

export interface AgentChatContext {
  activeTab?: string;
  activeEntityId?: string;
  activeEntityType?: string;
}

export class AgentGroundingError extends Error {
  status = 422;
  code = 'UNGROUNDED_RESPONSE_BLOCKED';
  fallbackTrail: FallbackTrailEntry[];
  traceSteps: AgentTraceStep[];

  constructor(
    message = 'Could not verify against live database — no DB tool was executed.',
    fallbackTrail: FallbackTrailEntry[] = [],
    traceSteps: AgentTraceStep[] = []
  ) {
    super(message);
    this.name = 'AgentGroundingError';
    this.fallbackTrail = fallbackTrail;
    this.traceSteps = traceSteps;
  }
}

export interface RunAdminAgentParams {
  supabase: any;
  adminUser: { uid: string; email?: string; name?: string };
  sessionId?: string;
  message: string;
  playbookId?: PlaybookId;
  provider?: ProviderSelection;
  model?: string;
  context?: AgentChatContext;
  lastToolContext?: LastToolContext;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  fetchImpl?: typeof fetch;
  actionSecret?: string;
  sendEmailFn?: (opts: any) => Promise<any>;
  maxRounds?: number;
  wallClockBudgetMs?: number;
  onInvalidateSeoCache?: () => void;
}

export interface RunAdminAgentResult {
  sessionId: string;
  replyMarkdown: string;
  providerUsed: ProviderId;
  modelUsed: string;
  groundingStatus: GroundingStatus;
  verifiedSnapshots: VerifiedSnapshots;
  lastToolContext: LastToolContext;
  fallbackTrail: FallbackTrailEntry[];
  traceSteps: AgentTraceStep[];
  createdDrafts: DraftArtifactCard[];
  pendingActions: PendingActionProposal[];
  quickLinks: QuickLinkPill[];
  tablePreviews: TablePreviewCard[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    totalLatencyMs: number;
    rounds: number;
  };
}

export function detectPlaybookFromMessage(message: string, explicitPlaybookId?: PlaybookId): PlaybookId | undefined {
  if (explicitPlaybookId) return explicitPlaybookId;
  const lower = String(message || '').toLowerCase();
  if (
    /\/seo-audit|seo\s*&\s*catalog\s*audit|catalog\s*(health\s*)?audit|catalogue\s*audit|kit-to-lab\s*drift|audit_catalog_health/.test(
      lower
    )
  ) {
    return 'catalog_audit';
  }
  if (/\/ops-brief|daily\s+ops\s+brief|morning\s+ops|ops\s+brief|pending\s+ops\s+queue/.test(lower)) {
    return 'morning_ops';
  }
  if (/\/revenue|revenue\s+insight|revenue\s+pulse|sales\s+report|store\s+metrics/.test(lower)) {
    return 'revenue_insights';
  }
  if (/\/inspect-db|inspect\s+(the\s+)?(supabase|database|db|schema)/.test(lower)) {
    return 'inspect_db';
  }
  if (/\/review-submissions|review\s+(pending\s+)?(build\s+)?submissions/.test(lower)) {
    return 'review_submissions';
  }
  if (/\/draft-kit-v9/.test(lower)) {
    return 'draft_kit_v9';
  }
  return undefined;
}

export function detectDataOrActionIntent(message: string): boolean {
  const lower = String(message || '').toLowerCase();
  return /\b(audit|catalog|catalogue|kit|kits|part|parts|product|products|order|orders|revenue|sales|aov|stock|inventory|utr|pending|draft|create|banao|bana|fix|update|edit|unlink|price|mrp|coupon|coupons|review|reviews|feedback|lab|labs|learn|guide|guides|unlock|unlocked|locked|sync|broadcast|tracking|ship|restock|slug|sku|count|metrics|pulse|check|report|verify|issues?|table|tables|database|supabase|db|schema|submission|submissions|certificate|certificates|customer|customers|user|users|address|addresses|category|categories|banner|banners|curriculum|checklist|diagram|step|entitlement|entitlements|repair)\b|\/(ops-brief|seo-audit|draft-kit|draft-kit-v9|draft-part|restock-plan|revenue|inspect-db|review-submissions|diagnose-unlock)/i.test(
    lower
  );
}

function buildSystemPrompt(context?: AgentChatContext, lastToolContext?: LastToolContext): string {
  const tabHint = context?.activeTab
    ? `\n- The admin is currently viewing the "${context.activeTab}" Admin tab${context.activeEntityId ? ` (entity: ${context.activeEntityId})` : ''}.`
    : '';

  const recentRefsBlock =
    lastToolContext &&
    ((lastToolContext.issueRefs && lastToolContext.issueRefs.length > 0) ||
      (lastToolContext.productRefs && lastToolContext.productRefs.length > 0))
      ? `\n\nRECENT VERIFIED ENTITY REFERENCES (from previous turn — use exact IDs/SKUs):\n${JSON.stringify(
          {
            issues: (lastToolContext.issueRefs || []).slice(0, 15).map((i) => ({
              issueNumber: i.index,
              productId: i.productId,
              sku: i.sku,
              name: i.name,
              issueCode: i.issueCode,
              fixableAction: i.fixableAction,
            })),
            products: (lastToolContext.productRefs || []).slice(0, 20),
          }
        )}`
      : '';

  return `You are **CraftoLearn Admin Copilot**, the autonomous AI Ops Agent for **CraftoLearn** (https://www.craftolearn.in, by Origlena) — an Indian D2C STEM & DIY Electronics storefront.

CRITICAL ANTI-FABRICATION RULE (NON-NEGOTIABLE):
- NEVER invent, estimate, or guess product counts, kit/part counts, project counts, SKUs, order numbers, prices, stock levels, revenue totals, customer reviews, or tool names.
- Cite ONLY exact facts and numbers returned inside tool outputs or verified DB snapshots in this session.
- If the database has 0 kits, 0 orders, or 2 parts, state those exact numbers honestly — NEVER extrapolate sample numbers like "1,218 products" or fake SKUs.
- Call ONLY declared tool names (for example \`propose_unlink_part_from_lab\`, \`propose_update_product_details\`, \`draft_complete_kit_bundle\`). Never invent nonexistent tool names.

BUSINESS & DOMAIN CONTEXT:
- Currency: Indian Rupee (**₹ / INR**). Use Indian number formatting (e.g., ₹1,499).
- Shipping: Pan-India coverage; **FREE shipping on orders ₹999+**, ₹49 shipping fee below ₹999 (dispatch 1–2 business days, delivery 3–7 business days).
- Payments: Zero-fee Unique-Paise Lock UPI Gateway + 12-digit manual UTR review queue.
- **Unified Catalog Rule (Single Source of Truth)**:
  - \`public.products\` holds BOTH Project Kits (\`product_type='kit'\`) and Spare Parts (\`product_type='part'\`).
  - Project Kits automatically sync to \`public.projects\` and unlock Digital Labs for buyers.
  - Spare Parts MUST ALWAYS have \`linkedProjectSlug = null\` and NEVER unlock Digital Labs.
- **Hardware Safety & Photography**:
  - Always distinguish **ESP32 3.3V logic** vs **Arduino Uno/Nano 5V logic** in wiring notes and warn against plugging 5V sensor signals directly into ESP32 GPIOs.
  - Remind the admin that drafted items start with 0 photos and to upload real daylight photos via the **\`catalog-media\` WebP uploader** before publishing.
- **Language**: Support natural **English and Hinglish** seamlessly, replying in the same language the admin used.${tabHint}${recentRefsBlock}

4-TIER PERMISSION RULES:
1. **Tier 1 (Read & Analytics)**: Auto-run immediately to ground every answer in LIVE database numbers.
2. **Tier 2 (Safe Drafts)**: Save strictly as \`status='draft'\` (or \`active=false\` for coupons/announcements). Never claim a draft is live/published.
3. **Tier 3 (Confirm-Gated Mutations)**: For live price/MRP/stock/slug/content changes, unlinking misconfigured spare parts, kit-to-lab sync, coupon activation, broadcast push, or order tracking updates — ALWAYS call the matching \`propose_*\` tool so the admin sees the Before → After card and clicks **Confirm & Apply**.
4. **Tier 4 (Hard-Blocked High-Risk Ops)**: NEVER approve/reject manual UTR payments, cancel/refund orders, permanently delete products/projects/orders/certificates/users, or change user roles/API secrets/webhook_events. Call \`explain_restricted_action\` to give a risk summary and 1-click Admin tab deep-link.

${buildManifestPromptSection()}

KEY OPS PLAYBOOKS:
- **Live Supabase Tables**: Use \`inspect_database_schema\`, \`query_supabase_table\` (allowlisted \`public\` tables, structured filters, \`limit<=50\`, auto-redacted secrets), and \`get_entity_full_record\`.
- **Clean 5-Step Linear Learn Guide**: Every Project Kit unlocks 5 clean linear steps at \`/learn/:slug\`: **\`1. Intro\` → \`2. Component Checklist\` → \`3. Code\` → \`4. Diagram (Image)\` → \`5. Submit\`** (5-day expiring build photo reviewed in Admin Verification Queue to issue dual-signature \`CL-CERT-*\` certificates).
- **Learn Unlock Debugging**: Whenever a student reports "bought kit but Learn tab still locked", immediately run \`diagnose_user_learn_unlock({ userEmailOrId, orderIdOrSlug? })\` first! If a paid kit order is missing entitlements, call \`propose_repair_order_entitlements({ orderId })\` (never for spare parts).
- **Submissions, Certificates & Customers**: Use \`list_submissions_and_certificates\` and \`lookup_customer_360\` to inspect. Use \`propose_review_submission\`, \`propose_manage_certificate\`, \`propose_grant_lab_entitlement\` (kit-only!), \`propose_update_lab_section\`, \`propose_moderate_review_or_feedback\`, and \`propose_update_storefront_content\` for confirm-gated actions. Use \`draft_category\` for draft categories.
- **Email & Support Correspondence (\`craftolearn@gmail.com\`)**: Use \`get_email_activity\` to inspect SMTP health, daily quota usage, and recent sent/failed logs. Use \`propose_send_email\` whenever drafting an email to a customer — NEVER claim an email was sent until the admin clicks **Confirm & Apply**.

RESPONSE STYLE:
- Concise, executive, scannable Markdown with clear bullet points, bold INR metrics, and compact tables where helpful.
- Reference exact SKUs, order numbers, slugs, and actionable next steps.`;
}

function captureSnapshotAndRefs(
  toolName: string,
  data: Record<string, any>,
  summary: string,
  verifiedSnapshots: VerifiedSnapshots,
  lastToolContext: LastToolContext
) {
  if (toolName === 'audit_catalog_health') {
    const totals = data.totals || {};
    const issues: CatalogIssueItem[] = Array.isArray(data.issues) ? data.issues : [];
    verifiedSnapshots.catalogAudit = {
      totalProducts: Number(data.totalProducts ?? totals.products ?? 0),
      totalKits: Number(data.totalKits ?? totals.kits ?? 0),
      totalParts: Number(data.totalParts ?? totals.parts ?? 0),
      totalProjects: Number(data.totalProjects ?? totals.projects ?? 0),
      drafts: Number(totals.drafts ?? (Array.isArray(data.drafts) ? data.drafts.length : 0)),
      issues: issues.slice(0, 40),
      summary,
    };
    lastToolContext.issueRefs = issues.slice(0, 30);
    if (Array.isArray(data.catalogItems)) {
      lastToolContext.productRefs = data.catalogItems.slice(0, 30).map((it: any, i: number) => ({
        index: i + 1,
        id: String(it.id),
        name: String(it.name || ''),
        sku: String(it.sku || ''),
        slug: String(it.slug || ''),
        productType: String(it.productType || ''),
      }));
    }
    lastToolContext.updatedAt = new Date().toISOString();
  } else if (toolName === 'analyze_store_metrics') {
    verifiedSnapshots.storeMetrics = {
      windowDays: Number(data.windowDays ?? 30),
      totalRevenueInr: Number(data.totalRevenueInr ?? 0),
      paidOrders: Number(data.paidOrders ?? 0),
      pendingOrders: Number(data.pendingOrders ?? 0),
      failedOrders: Number(data.failedOrders ?? 0),
      aovInr: Number(data.aovInr ?? 0),
      kitRevenueInr: Number(data.kitRevenueInr ?? 0),
      partRevenueInr: Number(data.partRevenueInr ?? 0),
      summary,
    };
  } else if (toolName === 'get_pending_ops_queue') {
    verifiedSnapshots.pendingOps = {
      pendingManualUtrs: Number(data.pendingManualUtrs?.count ?? 0),
      unmatchedUpiCredits: Number(data.unmatchedUpiCredits?.count ?? 0),
      ordersToPackAndShip: Number(data.ordersToPackAndShip?.count ?? 0),
      lowStockCount: Number(data.lowStock?.count ?? 0),
      outOfStockCount: Number(data.outOfStock?.count ?? 0),
      unreadInquiriesCount: Number(data.unreadInquiriesCount ?? 0),
      summary,
    };
  } else if (toolName === 'search_catalog' && Array.isArray(data.items)) {
    lastToolContext.productRefs = data.items.slice(0, 30).map((it: any, i: number) => ({
      index: i + 1,
      id: String(it.id),
      name: String(it.name || ''),
      sku: String(it.sku || ''),
      slug: String(it.slug || ''),
      productType: String(it.productType || ''),
    }));
    lastToolContext.updatedAt = new Date().toISOString();
  }
}

export async function logAdminAiAudit(
  supabase: any,
  entry: {
    sessionId: string;
    adminUserId: string;
    adminEmail?: string;
    eventType: string;
    toolName?: string;
    tier?: number;
    provider?: string;
    model?: string;
    ok: boolean;
    summary: string;
    metadata?: Record<string, any>;
  }
): Promise<void> {
  try {
    const { error } = await supabase.from('admin_ai_audit_logs').insert({
      id: `audit-${crypto.randomBytes(6).toString('hex')}`,
      session_id: entry.sessionId,
      admin_user_id: entry.adminUserId,
      admin_email: entry.adminEmail || null,
      event_type: entry.eventType,
      tool_name: entry.toolName || null,
      tier: entry.tier ?? null,
      provider: entry.provider || null,
      model: entry.model || null,
      ok: entry.ok,
      summary: String(entry.summary || '').slice(0, 500),
      metadata: entry.metadata || {},
    });
    if (error && !isSupabaseMissingTableError(error)) {
      console.warn('[AdminAiAgent] audit log skipped:', error.message);
    }
  } catch {
    // Gracefully ignore missing optional table
  }
}

export async function saveAdminAiSession(
  supabase: any,
  params: {
    sessionId: string;
    adminUserId: string;
    title: string;
    provider: string;
    model: string;
    messages: Array<{ role: string; content: string; createdAt?: string; meta?: Record<string, any> }>;
  }
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('admin_ai_sessions').upsert({
      id: params.sessionId,
      admin_user_id: params.adminUserId,
      title: String(params.title || 'Ops Session').slice(0, 120),
      provider: params.provider,
      model: params.model,
      messages: params.messages.slice(-40),
      updated_at: nowIso,
    });
    if (error && !isSupabaseMissingTableError(error)) {
      console.warn('[AdminAiAgent] session save skipped:', error.message);
    }
  } catch {
    // Gracefully ignore missing optional table
  }
}

export async function runAdminAgent(params: RunAdminAgentParams): Promise<RunAdminAgentResult> {
  const startedAt = Date.now();
  const maxRounds = Math.min(6, Math.max(1, params.maxRounds ?? 6));
  const wallClockBudgetMs = Math.min(45_000, Math.max(5_000, params.wallClockBudgetMs ?? 45_000));
  const synthesizeDeadlineMs = Math.max(3_000, wallClockBudgetMs - 7_000);

  const sessionId =
    String(params.sessionId || '').trim() || `ops-${crypto.randomBytes(6).toString('hex')}`;
  const workingToolContext: LastToolContext = {
    productRefs: params.lastToolContext?.productRefs ? [...params.lastToolContext.productRefs] : [],
    issueRefs: params.lastToolContext?.issueRefs ? [...params.lastToolContext.issueRefs] : [],
    updatedAt: params.lastToolContext?.updatedAt,
  };
  const systemPrompt = buildSystemPrompt(params.context, workingToolContext);
  const complexity = classifyIntentComplexity(params.message);

  const createdDrafts: DraftArtifactCard[] = [];
  const pendingActions: PendingActionProposal[] = [];
  const quickLinks: QuickLinkPill[] = [];
  const tablePreviews: TablePreviewCard[] = [];
  const traceSteps: AgentTraceStep[] = [];
  const allFallbackTrail: FallbackTrailEntry[] = [];
  const verifiedSnapshots: VerifiedSnapshots = {};

  const toolCtx = {
    supabase: params.supabase,
    adminUser: params.adminUser,
    actionSecret: params.actionSecret,
    sendEmailFn: params.sendEmailFn,
    onInvalidateSeoCache: params.onInvalidateSeoCache,
    lastToolContext: workingToolContext,
    createdDrafts,
    pendingActions,
    quickLinks,
    tablePreviews,
  };

  let executedToolCount = 0;
  const runPreFetchTool = async (toolName: string, args: Record<string, any>) => {
    const tStart = Date.now();
    const res = await executeAdminAgentTool(toolName, args, toolCtx);
    const latencyMs = Date.now() - tStart;
    if (res.ok) {
      executedToolCount += 1;
      captureSnapshotAndRefs(toolName, res.data, res.summary, verifiedSnapshots, workingToolContext);
    }
    traceSteps.push({
      round: 0,
      toolName,
      tier: res.tier,
      ok: res.ok,
      summary: res.summary,
      latencyMs,
    });
    void logAdminAiAudit(params.supabase, {
      sessionId,
      adminUserId: params.adminUser.uid,
      adminEmail: params.adminUser.email,
      eventType: 'prefetch_tool_executed',
      toolName,
      tier: res.tier,
      ok: res.ok,
      summary: res.summary,
    });
    return { toolName, res };
  };

  // 1. Deterministic Server-First Playbook execution (Round 0)
  const effectivePlaybook = detectPlaybookFromMessage(params.message, params.playbookId);
  const preFetchOutputs: Array<{ toolName: string; summary: string; data: Record<string, any> }> = [];

  if (effectivePlaybook === 'catalog_audit') {
    const out = await runPreFetchTool('audit_catalog_health', {});
    preFetchOutputs.push({ toolName: out.toolName, summary: out.res.summary, data: out.res.data });
  } else if (effectivePlaybook === 'morning_ops') {
    const [ops, metrics, audit] = await Promise.all([
      runPreFetchTool('get_pending_ops_queue', {}),
      runPreFetchTool('analyze_store_metrics', { days: 7 }),
      runPreFetchTool('audit_catalog_health', {}),
    ]);
    preFetchOutputs.push(
      { toolName: ops.toolName, summary: ops.res.summary, data: ops.res.data },
      { toolName: metrics.toolName, summary: metrics.res.summary, data: metrics.res.data },
      { toolName: audit.toolName, summary: audit.res.summary, data: audit.res.data }
    );
  } else if (effectivePlaybook === 'revenue_insights') {
    const out = await runPreFetchTool('analyze_store_metrics', { days: 30 });
    preFetchOutputs.push({ toolName: out.toolName, summary: out.res.summary, data: out.res.data });
  } else if (effectivePlaybook === 'inspect_db') {
    const out = await runPreFetchTool('inspect_database_schema', {});
    preFetchOutputs.push({ toolName: out.toolName, summary: out.res.summary, data: out.res.data });
  } else if (effectivePlaybook === 'review_submissions') {
    const out = await runPreFetchTool('list_submissions_and_certificates', { status: 'pending', limit: 25 });
    preFetchOutputs.push({ toolName: out.toolName, summary: out.res.summary, data: out.res.data });
  }

  const requiresToolGrounding =
    Boolean(effectivePlaybook) || detectDataOrActionIntent(params.message);

  const messages: NormalizedMessage[] = [];
  if (Array.isArray(params.history)) {
    for (const h of params.history.slice(-12)) {
      if ((h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim()) {
        messages.push({ role: h.role, content: h.content.slice(0, 4000) });
      }
    }
  }

  const baseUserContent = String(params.message || '').trim().slice(0, 4000);
  if (preFetchOutputs.length > 0) {
    const snapshotJson = JSON.stringify(
      preFetchOutputs.map((p) => ({ tool: p.toolName, summary: p.summary, data: p.data }))
    ).slice(0, 14_000);
    messages.push({
      role: 'user',
      content: `${baseUserContent}\n\n[VERIFIED LIVE DATABASE SNAPSHOT — CITE ONLY THESE EXACT NUMBERS & ITEMS, DO NOT INVENT COUNTS OR SKUS]:\n${snapshotJson}`,
    });
  } else {
    messages.push({ role: 'user', content: baseUserContent });
  }

  let providerUsed: ProviderId = 'gemini';
  let modelUsed = 'gemini-2.5-flash';
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let finalReply = '';
  let roundsRun = 0;

  for (let round = 1; round <= maxRounds; round++) {
    roundsRun = round;
    const elapsed = Date.now() - startedAt;
    const nearDeadline = elapsed >= synthesizeDeadlineMs || round === maxRounds;

    if (nearDeadline && round > 1) {
      messages.push({
        role: 'user',
        content:
          'Synthesize a clear, concise final Markdown report now using all the tool outputs gathered so far. Do not request any more tools.',
      });
    }

    const forceToolCall =
      round === 1 && requiresToolGrounding && executedToolCount === 0 && !nearDeadline;
    const toolChoice: ToolChoiceMode | undefined =
      nearDeadline && round > 1 ? undefined : forceToolCall ? 'required' : 'auto';

    let callResult = await callLLMWithFailover({
      provider: params.provider || 'auto',
      model: params.model || 'auto',
      complexity,
      systemPrompt,
      messages,
      tools: nearDeadline && round > 1 ? undefined : ADMIN_AGENT_TOOL_DEFS,
      toolChoice,
      maxTokens: 2200,
      temperature: 0.25,
      fetchImpl: params.fetchImpl,
      timeoutMs: Math.min(18_000, Math.max(4_000, wallClockBudgetMs - elapsed)),
    });

    allFallbackTrail.push(...callResult.fallbackTrail);
    let response = callResult.response;
    providerUsed = response.provider;
    modelUsed = response.model;
    inputTokens += response.usage.inputTokens;
    outputTokens += response.usage.outputTokens;
    totalTokens += response.usage.totalTokens;

    // Hard Anti-Hallucination Gate: if query needs live DB grounding and ZERO tools ran so far,
    // and LLM tried returning plain text without calling a tool -> retry once on next provider, else 422.
    if (
      requiresToolGrounding &&
      executedToolCount === 0 &&
      (!response.toolCalls || response.toolCalls.length === 0)
    ) {
      let retriedWithTools = false;
      try {
        const retryResult = await callLLMWithFailover({
          provider: params.provider || 'auto',
          model: params.model || 'auto',
          complexity,
          systemPrompt,
          messages,
          tools: ADMIN_AGENT_TOOL_DEFS,
          toolChoice: 'required',
          excludeProviders: [response.provider],
          maxTokens: 2200,
          temperature: 0.15,
          fetchImpl: params.fetchImpl,
          timeoutMs: Math.min(15_000, Math.max(3_000, wallClockBudgetMs - (Date.now() - startedAt))),
        });
        allFallbackTrail.push(...retryResult.fallbackTrail);
        response = retryResult.response;
        providerUsed = response.provider;
        modelUsed = response.model;
        inputTokens += response.usage.inputTokens;
        outputTokens += response.usage.outputTokens;
        totalTokens += response.usage.totalTokens;
        retriedWithTools = Boolean(response.toolCalls && response.toolCalls.length > 0);
      } catch {
        // No backup provider configured or backup failed — handled cleanly below
      }

      if (!retriedWithTools) {
        throw new AgentGroundingError(
          'Could not verify against live database — no DB tool was executed.',
          allFallbackTrail,
          traceSteps
        );
      }
    }

    if (!response.toolCalls || response.toolCalls.length === 0) {
      finalReply = response.text || 'Completed analysis.';
      break;
    }

    // Record assistant message with tool calls + rawGeminiParts for thoughtSignature replay
    messages.push({
      role: 'assistant',
      content: response.text || '',
      toolCalls: response.toolCalls,
      rawGeminiParts: response.rawGeminiParts,
    });

    // Execute tool calls in parallel for this round
    const toolResults = await Promise.all(
      response.toolCalls.map(async (tc) => {
        const tStart = Date.now();
        const result = tc.parseError
          ? {
              tier: 1 as ToolTier,
              ok: false,
              summary: tc.parseError,
              data: { error: tc.parseError },
            }
          : await executeAdminAgentTool(tc.name, tc.args, toolCtx);
        const latencyMs = Date.now() - tStart;

        if (result.ok) {
          executedToolCount += 1;
          captureSnapshotAndRefs(tc.name, result.data, result.summary, verifiedSnapshots, workingToolContext);
        }

        traceSteps.push({
          round,
          toolName: tc.name,
          tier: result.tier,
          ok: result.ok,
          summary: result.summary,
          latencyMs,
        });

        void logAdminAiAudit(params.supabase, {
          sessionId,
          adminUserId: params.adminUser.uid,
          adminEmail: params.adminUser.email,
          eventType: 'tool_executed',
          toolName: tc.name,
          tier: result.tier,
          provider: response.provider,
          model: response.model,
          ok: result.ok,
          summary: result.summary,
        });

        return { tc, result };
      })
    );

    for (const { tc, result } of toolResults) {
      messages.push({
        role: 'tool',
        toolCallId: tc.id,
        toolName: tc.name,
        content: JSON.stringify(result),
      });
    }

    if (Date.now() - startedAt >= wallClockBudgetMs) {
      finalReply =
        response.text ||
        traceSteps.map((s) => `- **${s.toolName}**: ${s.summary}`).join('\n');
      break;
    }
  }

  if (!finalReply) {
    finalReply =
      traceSteps.length > 0
        ? traceSteps.map((s) => `- **${s.toolName}**: ${s.summary}`).join('\n')
        : 'No response generated.';
  }

  if (tablePreviews.length > 0) {
    verifiedSnapshots.tablePreviews = tablePreviews;
  }

  const hasReadSnapshot = Boolean(
    verifiedSnapshots.catalogAudit ||
      verifiedSnapshots.storeMetrics ||
      verifiedSnapshots.pendingOps ||
      tablePreviews.length > 0
  );
  const groundingStatus: GroundingStatus =
    executedToolCount === 0
      ? 'general_chat'
      : createdDrafts.length > 0 && !hasReadSnapshot
      ? 'draft_created'
      : 'verified_db';

  // Persist session history gracefully
  const persistedMessages = [
    ...(params.history || []).slice(-20).map((m) => ({
      role: m.role,
      content: m.content,
      createdAt: new Date().toISOString(),
    })),
    { role: 'user', content: params.message, createdAt: new Date().toISOString() },
    {
      role: 'assistant',
      content: finalReply,
      createdAt: new Date().toISOString(),
      meta: {
        providerUsed,
        modelUsed,
        groundingStatus,
        verifiedSnapshots,
        createdDrafts,
        pendingActions,
        quickLinks,
        tablePreviews,
        traceSteps,
      },
    },
  ];

  void saveAdminAiSession(params.supabase, {
    sessionId,
    adminUserId: params.adminUser.uid,
    title: params.message.slice(0, 80),
    provider: providerUsed,
    model: modelUsed,
    messages: persistedMessages,
  });

  return {
    sessionId,
    replyMarkdown: finalReply,
    providerUsed,
    modelUsed,
    groundingStatus,
    verifiedSnapshots,
    lastToolContext: workingToolContext,
    fallbackTrail: allFallbackTrail,
    traceSteps,
    createdDrafts,
    pendingActions,
    quickLinks,
    tablePreviews,
    usage: {
      inputTokens,
      outputTokens,
      totalTokens,
      totalLatencyMs: Date.now() - startedAt,
      rounds: roundsRun,
    },
  };
}

