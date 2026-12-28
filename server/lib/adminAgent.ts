import crypto from 'node:crypto';
import {
  callLLMWithFailover,
  classifyIntentComplexity,
  FallbackTrailEntry,
  NormalizedMessage,
  ProviderId,
  ProviderSelection,
} from './aiProviders.js';
import {
  ADMIN_AGENT_TOOL_DEFS,
  DraftArtifactCard,
  executeAdminAgentTool,
  PendingActionProposal,
  QuickLinkPill,
  ToolTier,
} from './adminAgentTools.js';
import { isSupabaseMissingTableError } from './supabaseAdmin.js';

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

export interface RunAdminAgentParams {
  supabase: any;
  adminUser: { uid: string; email?: string; name?: string };
  sessionId?: string;
  message: string;
  provider?: ProviderSelection;
  model?: string;
  context?: AgentChatContext;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  fetchImpl?: typeof fetch;
  actionSecret?: string;
  maxRounds?: number;
  wallClockBudgetMs?: number;
  onInvalidateSeoCache?: () => void;
}

export interface RunAdminAgentResult {
  sessionId: string;
  replyMarkdown: string;
  providerUsed: ProviderId;
  modelUsed: string;
  fallbackTrail: FallbackTrailEntry[];
  traceSteps: AgentTraceStep[];
  createdDrafts: DraftArtifactCard[];
  pendingActions: PendingActionProposal[];
  quickLinks: QuickLinkPill[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    totalLatencyMs: number;
    rounds: number;
  };
}

function buildSystemPrompt(context?: AgentChatContext): string {
  const tabHint = context?.activeTab
    ? `\n- The admin is currently viewing the "${context.activeTab}" Admin tab${context.activeEntityId ? ` (entity: ${context.activeEntityId})` : ''}.`
    : '';

  return `You are **CraftoLearn Admin Copilot**, the autonomous AI Ops Agent for **CraftoLearn** (https://www.craftolearn.in, by Origlena) — an Indian D2C STEM & DIY Electronics storefront.

BUSINESS & DOMAIN CONTEXT:
- Currency: Indian Rupee (**₹ / INR**). Use Indian number formatting (e.g., ₹1,499, Lakhs/Crores when discussing large totals).
- Shipping: West Bengal & Pan-India coverage; **FREE shipping on orders ₹999+**, ₹79 shipping fee below ₹999.
- Payments: Zero-fee Unique-Paise Lock UPI Gateway + 12-digit manual UTR review queue.
- **Unified Catalog Rule (Single Source of Truth)**:
  - \`public.products\` holds BOTH Project Kits (\`product_type='kit'\`) and Spare Parts (\`product_type='part'\`).
  - Project Kits automatically sync to \`public.projects\` and unlock Digital Labs for buyers.
  - Spare Parts MUST ALWAYS have \`linkedProjectSlug = null\` and NEVER unlock Digital Labs.
- **Hardware Safety & Photography**:
  - Always distinguish **ESP32 3.3V logic** vs **Arduino Uno/Nano 5V logic** in wiring notes and warn against plugging 5V sensor signals directly into ESP32 GPIOs.
  - Remind the admin that drafted items start with 0 photos and to upload real daylight photos via the **\`catalog-media\` WebP uploader** before publishing.
- **Language**: Support natural **English and Hinglish** seamlessly, replying in the same language the admin used.
${tabHint}

4-TIER PERMISSION RULES:
1. **Tier 1 (Read & Analytics)**: Auto-run immediately to ground every answer in LIVE database numbers. Never fabricate revenue, stock, or order counts.
2. **Tier 2 (Safe Drafts)**: Save strictly as \`status='draft'\` (or \`active=false\` for coupons/announcements). Never claim a draft is live/published.
3. **Tier 3 (Confirm-Gated Mutations)**: For live price/MRP/stock/status changes, kit-to-lab sync, coupon activation, broadcast push, or order tracking updates — ALWAYS call the matching \`propose_*\` tool so the admin sees the Before → After card and clicks **Confirm & Apply**.
4. **Tier 4 (Hard-Blocked High-Risk Ops)**: NEVER approve/reject manual UTR payments, cancel/refund orders, or permanently delete products/projects/orders/certificates/users. Call \`explain_restricted_action\` to give a risk summary and 1-click Admin tab deep-link.

RESPONSE STYLE:
- Concise, executive, scannable Markdown with clear bullet points, bold INR metrics, and compact tables where helpful.
- Reference exact SKUs, order numbers, slugs, and actionable next steps.`;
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
  const systemPrompt = buildSystemPrompt(params.context);
  const complexity = classifyIntentComplexity(params.message);

  const messages: NormalizedMessage[] = [];
  if (Array.isArray(params.history)) {
    for (const h of params.history.slice(-12)) {
      if ((h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim()) {
        messages.push({ role: h.role, content: h.content.slice(0, 4000) });
      }
    }
  }
  messages.push({ role: 'user', content: String(params.message || '').trim().slice(0, 4000) });

  const createdDrafts: DraftArtifactCard[] = [];
  const pendingActions: PendingActionProposal[] = [];
  const quickLinks: QuickLinkPill[] = [];
  const traceSteps: AgentTraceStep[] = [];
  const allFallbackTrail: FallbackTrailEntry[] = [];

  let providerUsed: ProviderId = 'gemini';
  let modelUsed = 'gemini-2.5-flash';
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let finalReply = '';
  let roundsRun = 0;

  const toolCtx = {
    supabase: params.supabase,
    adminUser: params.adminUser,
    actionSecret: params.actionSecret,
    onInvalidateSeoCache: params.onInvalidateSeoCache,
    createdDrafts,
    pendingActions,
    quickLinks,
  };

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

    const { response, fallbackTrail } = await callLLMWithFailover({
      provider: params.provider || 'auto',
      model: params.model || 'auto',
      complexity,
      systemPrompt,
      messages,
      tools: nearDeadline && round > 1 ? undefined : ADMIN_AGENT_TOOL_DEFS,
      maxTokens: 2200,
      temperature: 0.25,
      fetchImpl: params.fetchImpl,
      timeoutMs: Math.min(18_000, Math.max(4_000, wallClockBudgetMs - elapsed)),
    });

    allFallbackTrail.push(...fallbackTrail);
    providerUsed = response.provider;
    modelUsed = response.model;
    inputTokens += response.usage.inputTokens;
    outputTokens += response.usage.outputTokens;
    totalTokens += response.usage.totalTokens;

    if (!response.toolCalls || response.toolCalls.length === 0) {
      finalReply = response.text || 'Completed analysis.';
      break;
    }

    // Record assistant message with tool calls
    messages.push({
      role: 'assistant',
      content: response.text || '',
      toolCalls: response.toolCalls,
    });

    // Execute tool calls in parallel for this round
    const toolResults = await Promise.all(
      response.toolCalls.map(async (tc) => {
        const tStart = Date.now();
        const result = await executeAdminAgentTool(tc.name, tc.args, toolCtx);
        const latencyMs = Date.now() - tStart;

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
        createdDrafts,
        pendingActions,
        quickLinks,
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
    fallbackTrail: allFallbackTrail,
    traceSteps,
    createdDrafts,
    pendingActions,
    quickLinks,
    usage: {
      inputTokens,
      outputTokens,
      totalTokens,
      totalLatencyMs: Date.now() - startedAt,
      rounds: roundsRun,
    },
  };
}
