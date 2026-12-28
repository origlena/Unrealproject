/**
 * Multi-Provider, Multi-Model LLM Abstraction with Normalized Tool Calling,
 * Provider-Safe Schema Sanitization, Thought-Signature Preservation,
 * Smart Auto-Routing, and Automatic Failover (zero external AI SDK bloat).
 */

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter';
export type ProviderSelection = 'auto' | ProviderId;
export type IntentComplexity = 'fast' | 'deep';
export type ToolChoiceMode = 'auto' | 'required' | 'none';

export interface NormalizedToolDef {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface NormalizedToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
  parseError?: string;
}

export interface NormalizedMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCalls?: NormalizedToolCall[];
  toolCallId?: string;
  toolName?: string;
  /** Verbatim parts returned by Gemini (preserves thought, thoughtSignature, functionCall). */
  rawGeminiParts?: any[];
}

export interface NormalizedUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface NormalizedLLMResponse {
  provider: ProviderId;
  model: string;
  text: string;
  toolCalls: NormalizedToolCall[];
  finishReason: string;
  usage: NormalizedUsage;
  latencyMs: number;
  rawGeminiParts?: any[];
}

export interface FallbackTrailEntry {
  provider: ProviderId;
  model: string;
  ok: boolean;
  status?: number;
  reason?: string;
  error?: string;
  latencyMs: number;
}

export interface ProviderModelSpec {
  id: string;
  label: string;
  tier: 'fast' | 'deep';
  badge?: 'Flagship' | 'Fast' | 'Code/Tech' | 'Lite';
}

export interface ProviderRegistryEntry {
  id: ProviderId;
  name: string;
  configured: boolean;
  envVar: string;
  envHint: string;
  defaultModel: string;
  models: ProviderModelSpec[];
}

export interface CandidateSpec {
  provider: ProviderId;
  model: string;
}

export interface CallLLMOptions {
  provider?: ProviderSelection;
  model?: string;
  complexity?: IntentComplexity;
  systemPrompt: string;
  messages: NormalizedMessage[];
  tools?: NormalizedToolDef[];
  toolChoice?: ToolChoiceMode;
  maxTokens?: number;
  temperature?: number;
  disableFallback?: boolean;
  excludeProviders?: ProviderId[];
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class ProviderHttpError extends Error {
  status: number;
  provider: ProviderId;
  model: string;
  retryable: boolean;

  constructor(message: string, provider: ProviderId, model: string, status: number) {
    super(message);
    this.name = 'ProviderHttpError';
    this.provider = provider;
    this.model = model;
    this.status = status;
    const lower = message.toLowerCase();
    const isToolQuirk400 =
      status === 400 &&
      (lower.includes('tool_use_failed') ||
        lower.includes('thought_signature') ||
        lower.includes('function_call') ||
        lower.includes('invalid_request_error') ||
        lower.includes('tool_choice') ||
        lower.includes('failed to call a function'));
    this.retryable =
      status === 404 ||
      status === 429 ||
      (status >= 500 && status <= 504) ||
      status === 408 ||
      isToolQuirk400;
  }
}

const DEFAULT_TIMEOUT_MS = 18_000;

function getOpenAiBaseUrl(): string {
  const raw = String(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  return raw.replace(/\/+$/, '');
}

function getProviderApiKey(id: ProviderId): string {
  switch (id) {
    case 'gemini':
      return String(process.env.GEMINI_API_KEY || '').trim();
    case 'openai':
      return String(process.env.OPENAI_API_KEY || '').trim();
    case 'anthropic':
      return String(process.env.ANTHROPIC_API_KEY || '').trim();
    case 'groq':
      return String(process.env.GROQ_API_KEY || '').trim();
    case 'openrouter':
      return String(process.env.OPENROUTER_API_KEY || '').trim();
  }
}

function getOpenRouterModels(): ProviderModelSpec[] {
  const custom = String(process.env.OPENROUTER_DEFAULT_MODEL || '').trim();
  const base: ProviderModelSpec[] = [
    { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4 (OR)', tier: 'deep', badge: 'Flagship' },
    { id: 'openai/gpt-4.1', label: 'GPT-4.1 (OR)', tier: 'deep', badge: 'Code/Tech' },
    { id: 'deepseek/deepseek-chat-v3-0324', label: 'DeepSeek V3 (OR)', tier: 'deep', badge: 'Fast' },
    { id: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro (OR)', tier: 'deep', badge: 'Flagship' },
  ];
  if (custom && !base.some((m) => m.id === custom)) {
    return [{ id: custom, label: custom, tier: 'deep', badge: 'Flagship' }, ...base];
  }
  return base;
}

export function getProviderRegistry(): ProviderRegistryEntry[] {
  const orModels = getOpenRouterModels();
  const customOrDefault = String(process.env.OPENROUTER_DEFAULT_MODEL || '').trim();

  return [
    {
      id: 'gemini',
      name: 'Google Gemini',
      configured: Boolean(getProviderApiKey('gemini')),
      envVar: 'GEMINI_API_KEY',
      envHint: 'Set GEMINI_API_KEY in Vercel',
      defaultModel: 'gemini-2.5-flash',
      models: [
        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', tier: 'deep', badge: 'Flagship' },
        { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'fast', badge: 'Fast' },
        { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', tier: 'fast', badge: 'Lite' },
      ],
    },
    {
      id: 'groq',
      name: 'Groq',
      configured: Boolean(getProviderApiKey('groq')),
      envVar: 'GROQ_API_KEY',
      envHint: 'Set GROQ_API_KEY in Vercel',
      defaultModel: 'llama-3.3-70b-versatile',
      models: [
        { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', tier: 'fast', badge: 'Flagship' },
        { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout 17B', tier: 'fast', badge: 'Fast' },
        { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B', tier: 'deep', badge: 'Code/Tech' },
      ],
    },
    {
      id: 'openrouter',
      name: 'OpenRouter',
      configured: Boolean(getProviderApiKey('openrouter')),
      envVar: 'OPENROUTER_API_KEY',
      envHint: 'Set OPENROUTER_API_KEY in Vercel',
      defaultModel: customOrDefault || 'anthropic/claude-sonnet-4',
      models: orModels,
    },
    {
      id: 'openai',
      name: 'OpenAI (Direct)',
      configured: Boolean(getProviderApiKey('openai')),
      envVar: 'OPENAI_API_KEY',
      envHint: 'Set OPENAI_API_KEY in Vercel',
      defaultModel: 'gpt-4.1-mini',
      models: [
        { id: 'gpt-4.1', label: 'GPT-4.1', tier: 'deep', badge: 'Flagship' },
        { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', tier: 'fast', badge: 'Fast' },
        { id: 'o4-mini', label: 'o4-mini', tier: 'deep', badge: 'Code/Tech' },
      ],
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude (Direct)',
      configured: Boolean(getProviderApiKey('anthropic')),
      envVar: 'ANTHROPIC_API_KEY',
      envHint: 'Set ANTHROPIC_API_KEY in Vercel',
      defaultModel: 'claude-sonnet-4-20250514',
      models: [
        { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', tier: 'deep', badge: 'Flagship' },
        { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', tier: 'fast', badge: 'Fast' },
      ],
    },
  ];
}

export function classifyIntentComplexity(message: string): IntentComplexity {
  const text = String(message || '').toLowerCase();
  const deepKeywords = [
    'curriculum',
    'syllabus',
    'module',
    'lesson',
    'viva',
    'wiring',
    'pinout',
    'schematic',
    'firmware',
    'starter code',
    'audit',
    'seo',
    'strategy',
    'strategic',
    'growth',
    'forecast',
    'deep dive',
    'draft new project kit',
    'project kit',
    'complete kit',
    'bulk draft',
    'compare',
    'margin analysis',
    'root cause',
    'diagnose',
    'roadmap',
    'full catalog',
  ];
  if (text.length > 260) return 'deep';
  if (deepKeywords.some((kw) => text.includes(kw))) return 'deep';
  return 'fast';
}

export function resolveCandidateChain(params: {
  provider?: ProviderSelection;
  model?: string;
  complexity?: IntentComplexity;
  disableFallback?: boolean;
  excludeProviders?: ProviderId[];
}): CandidateSpec[] {
  const registry = getProviderRegistry();
  const byId = new Map<ProviderId, ProviderRegistryEntry>(registry.map((p) => [p.id, p]));
  const excluded = new Set<ProviderId>(params.excludeProviders || []);
  const isAvailable = (id: ProviderId) => Boolean(byId.get(id)?.configured) && !excluded.has(id);

  const complexity: IntentComplexity = params.complexity || 'fast';
  const customOrDefault = String(process.env.OPENROUTER_DEFAULT_MODEL || '').trim();

  const autoFastChain: CandidateSpec[] = [
    { provider: 'gemini', model: 'gemini-2.5-flash' },
    { provider: 'groq', model: 'llama-3.3-70b-versatile' },
    { provider: 'groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'openrouter', model: 'deepseek/deepseek-chat-v3-0324' },
    { provider: 'gemini', model: 'gemini-2.5-flash-lite' },
    { provider: 'openai', model: 'gpt-4.1-mini' },
    { provider: 'anthropic', model: 'claude-3-5-haiku-latest' },
  ];
  const autoDeepChain: CandidateSpec[] = [
    { provider: 'gemini', model: 'gemini-2.5-pro' },
    ...(customOrDefault ? [{ provider: 'openrouter' as ProviderId, model: customOrDefault }] : []),
    { provider: 'openrouter', model: 'anthropic/claude-sonnet-4' },
    { provider: 'openrouter', model: 'openai/gpt-4.1' },
    { provider: 'openrouter', model: 'deepseek/deepseek-chat-v3-0324' },
    { provider: 'groq', model: 'llama-3.3-70b-versatile' },
    { provider: 'gemini', model: 'gemini-2.5-flash' },
    { provider: 'anthropic', model: 'claude-sonnet-4-20250514' },
    { provider: 'openai', model: 'gpt-4.1' },
  ];

  const baseChain = complexity === 'deep' ? autoDeepChain : autoFastChain;
  const requestedProvider = params.provider && params.provider !== 'auto' ? params.provider : null;
  const requestedModel = params.model && params.model !== 'auto' ? params.model.trim() : '';

  const dedupe = (list: CandidateSpec[]) => {
    const seen = new Set<string>();
    const out: CandidateSpec[] = [];
    for (const c of list) {
      const k = `${c.provider}:${c.model}`;
      if (!seen.has(k) && isAvailable(c.provider)) {
        seen.add(k);
        out.push(c);
      }
    }
    return out;
  };

  if (requestedProvider) {
    const entry = byId.get(requestedProvider);
    const chosenModel = requestedModel || entry?.defaultModel || 'default';
    const primary: CandidateSpec[] = isAvailable(requestedProvider)
      ? [{ provider: requestedProvider, model: chosenModel }]
      : [];
    if (params.disableFallback) return primary;
    return dedupe([...primary, ...baseChain]);
  }

  return dedupe(baseChain);
}

// =========================================================================
// Provider-Safe JSON Schema Sanitizer & Argument Parser
// =========================================================================

const UNSUPPORTED_SCHEMA_KEYS = new Set([
  'additionalProperties',
  '$schema',
  'default',
  'examples',
  '$id',
  '$comment',
]);

/**
 * Recursively strips unsupported JSON Schema keys and flattens nullable types
 * so Gemini, OpenAI, Anthropic, Groq, and OpenRouter accept every tool cleanly.
 */
export function sanitizeToolParameters(schema: any, opts: { strictGemini?: boolean } = {}): any {
  if (schema == null || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) {
    return schema.map((item) => sanitizeToolParameters(item, opts));
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (UNSUPPORTED_SCHEMA_KEYS.has(k)) continue;

    // Flatten nullable arrays like type: ['string', 'null'] -> 'string'
    if (k === 'type' && Array.isArray(v)) {
      const nonNull = v.filter((t) => t !== 'null');
      out.type = nonNull[0] || 'string';
      continue;
    }

    // Flatten simple anyOf nullable schemas: [{ type: 'string' }, { type: 'null' }]
    if ((k === 'anyOf' || k === 'oneOf') && Array.isArray(v)) {
      const nonNullBranches = v.filter((b) => b && typeof b === 'object' && b.type !== 'null');
      if (nonNullBranches.length === 1) {
        const sanitizedBranch = sanitizeToolParameters(nonNullBranches[0], opts);
        Object.assign(out, sanitizedBranch);
        continue;
      }
      if (opts.strictGemini) {
        const firstValid = nonNullBranches[0] || v[0];
        if (firstValid && typeof firstValid === 'object') {
          Object.assign(out, sanitizeToolParameters(firstValid, opts));
        }
        continue;
      }
    }

    if (k === 'description' && typeof v === 'string') {
      out[k] = v.slice(0, 320);
      continue;
    }

    out[k] = sanitizeToolParameters(v, opts);
  }
  return out;
}

/**
 * Safely parses tool arguments even if an LLM emits markdown fences or trailing commas.
 */
export function parseToolArgumentsSafe(rawArgs: unknown): {
  args: Record<string, any>;
  parseError?: string;
} {
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    return { args: rawArgs as Record<string, any> };
  }
  if (typeof rawArgs !== 'string') {
    return { args: {} };
  }
  let cleaned = rawArgs.trim();
  if (!cleaned) return { args: {} };

  // Strip wrapping markdown code fences if present
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { args: parsed };
    }
    return { args: {}, parseError: 'Tool arguments JSON must be an object.' };
  } catch {
    // Repair minor trailing commas before } or ]
    const repaired = cleaned.replace(/,\s*([}\]])/g, '$1');
    try {
      const parsed2 = JSON.parse(repaired);
      if (parsed2 && typeof parsed2 === 'object' && !Array.isArray(parsed2)) {
        return { args: parsed2 };
      }
    } catch (err: any) {
      return {
        args: {},
        parseError: `Malformed tool argument JSON (${err?.message || 'parse error'}): ${cleaned.slice(0, 160)}`,
      };
    }
    return { args: {}, parseError: 'Malformed tool argument JSON.' };
  }
}

// =========================================================================
// Adapter 1: Google Gemini (native REST functionDeclarations + thoughtSignature)
// =========================================================================

export function formatGeminiRequest(opts: {
  systemPrompt: string;
  messages: NormalizedMessage[];
  tools?: NormalizedToolDef[];
  toolChoice?: ToolChoiceMode;
  maxTokens?: number;
  temperature?: number;
}) {
  const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
  let activeGeminiCallTurn = false;

  for (const msg of opts.messages) {
    if (msg.role === 'user') {
      activeGeminiCallTurn = false;
      contents.push({ role: 'user', parts: [{ text: msg.content || '' }] });
    } else if (msg.role === 'assistant') {
      if (Array.isArray(msg.rawGeminiParts) && msg.rawGeminiParts.length > 0) {
        // Replay Gemini parts verbatim (keeps thought, thoughtSignature, functionCall)
        contents.push({ role: 'model', parts: msg.rawGeminiParts });
        activeGeminiCallTurn = msg.rawGeminiParts.some((p) => Boolean(p?.functionCall));
      } else if (msg.toolCalls && msg.toolCalls.length > 0) {
        // Turn came from a non-Gemini provider without thoughtSignature:
        // downgrade safely to plain text so Gemini never rejects unsigned functionCall parts
        activeGeminiCallTurn = false;
        const toolSummary = msg.toolCalls
          .map((tc) => `${tc.name}(${JSON.stringify(tc.args || {})})`)
          .join(', ');
        const text = [msg.content, `[Executed earlier via failover: ${toolSummary}]`]
          .filter(Boolean)
          .join('\n');
        contents.push({ role: 'model', parts: [{ text }] });
      } else if (msg.content) {
        activeGeminiCallTurn = false;
        contents.push({ role: 'model', parts: [{ text: msg.content }] });
      }
    } else if (msg.role === 'tool') {
      let parsedResp: any;
      try {
        parsedResp = JSON.parse(msg.content);
      } catch {
        parsedResp = { result: msg.content };
      }

      if (!activeGeminiCallTurn) {
        // Matching assistant turn was non-Gemini plain text; emit compact text result
        const summaryLine = `[Result for ${msg.toolName || 'tool'}]: ${
          typeof parsedResp === 'object' ? JSON.stringify(parsedResp) : String(msg.content)
        }`;
        const prev = contents[contents.length - 1];
        if (prev && prev.role === 'user') {
          prev.parts.push({ text: summaryLine });
        } else {
          contents.push({ role: 'user', parts: [{ text: summaryLine }] });
        }
        continue;
      }

      // Always wrap Gemini functionResponse.response as a plain object { ok, data }
      const responsePayload =
        parsedResp && typeof parsedResp === 'object' && !Array.isArray(parsedResp) && 'ok' in parsedResp
          ? parsedResp
          : {
              ok: true,
              data: parsedResp,
            };

      const prev = contents[contents.length - 1];
      const part = {
        functionResponse: {
          name: msg.toolName || 'tool',
          response: responsePayload,
        },
      };
      if (prev && prev.role === 'user' && prev.parts.some((p) => p.functionResponse)) {
        prev.parts.push(part);
      } else {
        contents.push({ role: 'user', parts: [part] });
      }
    }
  }

  const body: Record<string, any> = {
    system_instruction: { parts: [{ text: opts.systemPrompt }] },
    contents,
    generationConfig: {
      maxOutputTokens: opts.maxTokens || 2048,
      ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
    },
  };

  if (opts.tools && opts.tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: opts.tools.map((t) => ({
          name: t.name,
          description: t.description.slice(0, 360),
          parameters: sanitizeToolParameters(t.parameters, { strictGemini: true }),
        })),
      },
    ];
    if (opts.toolChoice) {
      const mode =
        opts.toolChoice === 'required' ? 'ANY' : opts.toolChoice === 'none' ? 'NONE' : 'AUTO';
      body.toolConfig = { functionCallingConfig: { mode } };
    }
  }

  return body;
}

export function parseGeminiResponse(
  raw: any,
  model: string,
  latencyMs: number
): NormalizedLLMResponse {
  const candidate = raw?.candidates?.[0];
  const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const textParts: string[] = [];
  const toolCalls: NormalizedToolCall[] = [];

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (typeof p?.text === 'string' && p.text.length > 0 && !p?.thought) {
      textParts.push(p.text);
    } else if (p?.functionCall?.name) {
      const parsed = parseToolArgumentsSafe(p.functionCall.args);
      toolCalls.push({
        id: `gem_tc_${Date.now()}_${i}`,
        name: String(p.functionCall.name),
        args: parsed.args,
        ...(parsed.parseError ? { parseError: parsed.parseError } : {}),
      });
    }
  }

  const inputTokens = Number(raw?.usageMetadata?.promptTokenCount || 0);
  const outputTokens = Number(raw?.usageMetadata?.candidatesTokenCount || 0);

  return {
    provider: 'gemini',
    model,
    text: textParts.join('\n').trim(),
    toolCalls,
    finishReason: String(candidate?.finishReason || 'STOP'),
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: Number(raw?.usageMetadata?.totalTokenCount || inputTokens + outputTokens),
    },
    latencyMs,
    rawGeminiParts: parts.length > 0 ? parts : undefined,
  };
}

// =========================================================================
// Adapter 2 & 4: OpenAI-Compatible (OpenAI, Groq, OpenRouter)
// =========================================================================

export function formatOpenAiRequest(opts: {
  model: string;
  systemPrompt: string;
  messages: NormalizedMessage[];
  tools?: NormalizedToolDef[];
  toolChoice?: ToolChoiceMode;
  maxTokens?: number;
  temperature?: number;
}) {
  const messages: any[] = [{ role: 'system', content: opts.systemPrompt }];

  for (const msg of opts.messages) {
    if (msg.role === 'user') {
      messages.push({ role: 'user', content: msg.content || '' });
    } else if (msg.role === 'assistant') {
      const entry: any = {
        role: 'assistant',
        content: msg.content || (msg.toolCalls && msg.toolCalls.length > 0 ? null : ''),
      };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        entry.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args || {}),
          },
        }));
      }
      messages.push(entry);
    } else if (msg.role === 'tool') {
      messages.push({
        role: 'tool',
        tool_call_id: msg.toolCallId || 'unknown',
        content: msg.content || '{}',
      });
    }
  }

  const isReasoningModel = /^o\d/i.test(opts.model);
  const body: Record<string, any> = {
    model: opts.model,
    messages,
  };

  if (isReasoningModel) {
    body.max_completion_tokens = opts.maxTokens || 2048;
  } else {
    body.max_tokens = opts.maxTokens || 2048;
    if (opts.temperature !== undefined) body.temperature = opts.temperature;
  }

  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description.slice(0, 360),
        parameters: sanitizeToolParameters(t.parameters),
      },
    }));
    body.tool_choice =
      opts.toolChoice === 'required' ? 'required' : opts.toolChoice === 'none' ? 'none' : 'auto';
  }

  return body;
}

export function parseOpenAiResponse(
  raw: any,
  provider: ProviderId,
  model: string,
  latencyMs: number
): NormalizedLLMResponse {
  const choice = raw?.choices?.[0];
  const message = choice?.message || {};
  const text = typeof message.content === 'string' ? message.content.trim() : '';
  const rawCalls: any[] = Array.isArray(message.tool_calls) ? message.tool_calls : [];

  const toolCalls: NormalizedToolCall[] = rawCalls
    .filter((tc) => tc?.function?.name)
    .map((tc, i) => {
      const parsed = parseToolArgumentsSafe(tc.function.arguments);
      return {
        id: String(tc.id || `oai_tc_${Date.now()}_${i}`),
        name: String(tc.function.name),
        args: parsed.args,
        ...(parsed.parseError ? { parseError: parsed.parseError } : {}),
      };
    });

  const inputTokens = Number(raw?.usage?.prompt_tokens || 0);
  const outputTokens = Number(raw?.usage?.completion_tokens || 0);

  return {
    provider,
    model,
    text,
    toolCalls,
    finishReason: String(choice?.finish_reason || 'stop'),
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: Number(raw?.usage?.total_tokens || inputTokens + outputTokens),
    },
    latencyMs,
  };
}

// =========================================================================
// Adapter 3: Anthropic Claude (Messages API 2023-06-01)
// =========================================================================

export function formatAnthropicRequest(opts: {
  model: string;
  systemPrompt: string;
  messages: NormalizedMessage[];
  tools?: NormalizedToolDef[];
  toolChoice?: ToolChoiceMode;
  maxTokens?: number;
  temperature?: number;
}) {
  const messages: Array<{ role: 'user' | 'assistant'; content: any }> = [];

  for (const msg of opts.messages) {
    if (msg.role === 'user') {
      const prev = messages[messages.length - 1];
      const block = { type: 'text', text: msg.content || '' };
      if (prev && prev.role === 'user' && Array.isArray(prev.content)) {
        prev.content.push(block);
      } else {
        messages.push({ role: 'user', content: [block] });
      }
    } else if (msg.role === 'assistant') {
      const blocks: any[] = [];
      if (msg.content) blocks.push({ type: 'text', text: msg.content });
      for (const tc of msg.toolCalls || []) {
        blocks.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.name,
          input: tc.args || {},
        });
      }
      if (blocks.length > 0) {
        messages.push({ role: 'assistant', content: blocks });
      }
    } else if (msg.role === 'tool') {
      const block = {
        type: 'tool_result',
        tool_use_id: msg.toolCallId || 'unknown',
        content: msg.content || '{}',
      };
      const prev = messages[messages.length - 1];
      if (prev && prev.role === 'user' && Array.isArray(prev.content)) {
        prev.content.push(block);
      } else {
        messages.push({ role: 'user', content: [block] });
      }
    }
  }

  const body: Record<string, any> = {
    model: opts.model,
    system: opts.systemPrompt,
    max_tokens: opts.maxTokens || 2048,
    messages,
  };

  if (opts.temperature !== undefined) {
    body.temperature = opts.temperature;
  }

  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools.map((t) => ({
      name: t.name,
      description: t.description.slice(0, 360),
      input_schema: sanitizeToolParameters(t.parameters),
    }));
    if (opts.toolChoice === 'required') {
      body.tool_choice = { type: 'any' };
    } else if (opts.toolChoice === 'none') {
      body.tool_choice = { type: 'none' };
    } else if (opts.toolChoice === 'auto') {
      body.tool_choice = { type: 'auto' };
    }
  }

  return body;
}

export function parseAnthropicResponse(
  raw: any,
  model: string,
  latencyMs: number
): NormalizedLLMResponse {
  const blocks: any[] = Array.isArray(raw?.content) ? raw.content : [];
  const textParts: string[] = [];
  const toolCalls: NormalizedToolCall[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b?.type === 'text' && typeof b.text === 'string') {
      textParts.push(b.text);
    } else if (b?.type === 'tool_use' && b.name) {
      const parsed = parseToolArgumentsSafe(b.input);
      toolCalls.push({
        id: String(b.id || `ant_tc_${Date.now()}_${i}`),
        name: String(b.name),
        args: parsed.args,
        ...(parsed.parseError ? { parseError: parsed.parseError } : {}),
      });
    }
  }

  const inputTokens = Number(raw?.usage?.input_tokens || 0);
  const outputTokens = Number(raw?.usage?.output_tokens || 0);

  return {
    provider: 'anthropic',
    model,
    text: textParts.join('\n').trim(),
    toolCalls,
    finishReason: String(raw?.stop_reason || 'end_turn'),
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
    },
    latencyMs,
  };
}

// =========================================================================
// Single Provider Call, Failover Runner & Connectivity Check
// =========================================================================

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callSingleProvider(
  candidate: CandidateSpec,
  opts: CallLLMOptions
): Promise<NormalizedLLMResponse> {
  const apiKey = getProviderApiKey(candidate.provider);
  if (!apiKey) {
    throw new ProviderHttpError(
      `Provider ${candidate.provider} is not configured.`,
      candidate.provider,
      candidate.model,
      503
    );
  }

  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = Math.min(Math.max(opts.timeoutMs || DEFAULT_TIMEOUT_MS, 1000), 30_000);
  const startedAt = Date.now();

  let parsedResp: NormalizedLLMResponse;

  if (candidate.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = formatGeminiRequest({
      systemPrompt: opts.systemPrompt,
      messages: opts.messages,
      tools: opts.tools,
      toolChoice: opts.toolChoice,
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
    });
    const res = await fetchWithTimeout(
      fetchImpl,
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify(body),
      },
      timeoutMs
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = json?.error?.message || `Gemini HTTP ${res.status}`;
      throw new ProviderHttpError(msg, 'gemini', candidate.model, res.status);
    }
    parsedResp = parseGeminiResponse(json, candidate.model, Date.now() - startedAt);
  } else if (candidate.provider === 'anthropic') {
    const body = formatAnthropicRequest({
      model: candidate.model,
      systemPrompt: opts.systemPrompt,
      messages: opts.messages,
      tools: opts.tools,
      toolChoice: opts.toolChoice,
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
    });
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      },
      timeoutMs
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = json?.error?.message || `Anthropic HTTP ${res.status}`;
      throw new ProviderHttpError(msg, 'anthropic', candidate.model, res.status);
    }
    parsedResp = parseAnthropicResponse(json, candidate.model, Date.now() - startedAt);
  } else {
    // OpenAI-compatible tier: openai | groq | openrouter
    let endpoint = `${getOpenAiBaseUrl()}/chat/completions`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };

    if (candidate.provider === 'groq') {
      endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    } else if (candidate.provider === 'openrouter') {
      endpoint = 'https://openrouter.ai/api/v1/chat/completions';
      headers['HTTP-Referer'] = 'https://www.craftolearn.in';
      headers['X-Title'] = 'CraftoLearn Admin Copilot';
    }

    const body = formatOpenAiRequest({
      model: candidate.model,
      systemPrompt: opts.systemPrompt,
      messages: opts.messages,
      tools: opts.tools,
      toolChoice: opts.toolChoice,
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
    });

    const res = await fetchWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      },
      timeoutMs
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const errCode = json?.error?.code ? `[${json.error.code}] ` : '';
      const msg = `${errCode}${json?.error?.message || `${candidate.provider} HTTP ${res.status}`}`;
      throw new ProviderHttpError(msg, candidate.provider, candidate.model, res.status);
    }
    parsedResp = parseOpenAiResponse(json, candidate.provider, candidate.model, Date.now() - startedAt);
  }

  if (!parsedResp.text && parsedResp.toolCalls.length === 0) {
    throw new ProviderHttpError(
      `${candidate.provider}/${candidate.model} returned an empty response.`,
      candidate.provider,
      candidate.model,
      502
    );
  }

  return parsedResp;
}

export async function callLLMWithFailover(opts: CallLLMOptions): Promise<{
  response: NormalizedLLMResponse;
  fallbackTrail: FallbackTrailEntry[];
}> {
  const candidates = resolveCandidateChain({
    provider: opts.provider,
    model: opts.model,
    complexity: opts.complexity,
    disableFallback: opts.disableFallback,
    excludeProviders: opts.excludeProviders,
  });

  if (candidates.length === 0) {
    throw new Error(
      'No AI provider is configured. Set at least one key in Vercel / .env: GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY.'
    );
  }

  const fallbackTrail: FallbackTrailEntry[] = [];
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    const startedAt = Date.now();
    try {
      const response = await callSingleProvider(candidate, opts);
      fallbackTrail.push({
        provider: candidate.provider,
        model: candidate.model,
        ok: true,
        latencyMs: response.latencyMs,
      });
      return { response, fallbackTrail };
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      const status = err instanceof ProviderHttpError ? err.status : isAbort ? 408 : 500;
      const msg = isAbort
        ? `Timeout after ${opts.timeoutMs || DEFAULT_TIMEOUT_MS}ms`
        : String(err?.message || 'Unknown provider error');

      fallbackTrail.push({
        provider: candidate.provider,
        model: candidate.model,
        ok: false,
        status,
        reason: msg,
        error: msg,
        latencyMs: Date.now() - startedAt,
      });
      lastError = err instanceof Error ? err : new Error(msg);

      if (opts.disableFallback) {
        break;
      }
    }
  }

  throw lastError || new Error('All configured AI providers failed.');
}

export async function testProviderConnectivity(params: {
  provider?: ProviderSelection;
  model?: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  provider: ProviderId;
  model: string;
  latencyMs: number;
  supportsTools: boolean;
  error?: string;
}> {
  const registry = getProviderRegistry();
  const targetProvider: ProviderId =
    params.provider && params.provider !== 'auto'
      ? params.provider
      : registry.find((p) => p.configured)?.id || 'gemini';

  const entry = registry.find((p) => p.id === targetProvider);
  const targetModel =
    params.model && params.model !== 'auto'
      ? params.model.trim()
      : entry?.defaultModel || 'gemini-2.5-flash';

  if (!entry?.configured) {
    return {
      ok: false,
      provider: targetProvider,
      model: targetModel,
      latencyMs: 0,
      supportsTools: false,
      error: `Set ${entry?.envVar || 'API key'} in Vercel environment variables.`,
    };
  }

  const startedAt = Date.now();
  try {
    const pingTools: NormalizedToolDef[] = [
      {
        name: 'health_ping',
        description: 'Acknowledge connectivity ping.',
        parameters: {
          type: 'object',
          properties: { status: { type: 'string' } },
          required: ['status'],
        },
      },
    ];
    const resp = await callSingleProvider(
      { provider: targetProvider, model: targetModel },
      {
        provider: targetProvider,
        model: targetModel,
        systemPrompt: 'Call the health_ping tool with status="ok".',
        messages: [{ role: 'user', content: 'Ping check.' }],
        tools: pingTools,
        toolChoice: 'required',
        maxTokens: 96,
        temperature: 0,
        timeoutMs: 8000,
        fetchImpl: params.fetchImpl,
      }
    );
    return {
      ok: true,
      provider: targetProvider,
      model: targetModel,
      latencyMs: resp.latencyMs,
      supportsTools: resp.toolCalls.length > 0,
    };
  } catch (err: any) {
    return {
      ok: false,
      provider: targetProvider,
      model: targetModel,
      latencyMs: Date.now() - startedAt,
      supportsTools: false,
      error: String(err?.message || 'Connectivity test failed'),
    };
  }
}
