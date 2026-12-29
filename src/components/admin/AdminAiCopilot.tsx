import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';

export interface ProviderModelSpec {
  id: string;
  label: string;
  tier: 'fast' | 'deep';
  badge?: 'Flagship' | 'Fast' | 'Code/Tech' | 'Lite';
}

export interface ProviderInfo {
  id: 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter';
  name: string;
  configured: boolean;
  envVar: string;
  envHint: string;
  defaultModel: string;
  models: ProviderModelSpec[];
}

export interface ProviderTestResult {
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  supportsTools: boolean;
  error?: string;
}

export type PlaybookId =
  | 'morning_ops'
  | 'catalog_audit'
  | 'revenue_insights'
  | 'inspect_db'
  | 'review_submissions'
  | 'draft_kit_v9';
export type GroundingStatus = 'verified_db' | 'draft_created' | 'general_chat';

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

export interface CatalogIssueItem {
  index: number;
  id: string;
  productId: string;
  name: string;
  sku: string;
  slug: string;
  productType: 'kit' | 'part';
  issueCode: string;
  severity: 'high' | 'medium' | 'low';
  detail: string;
  fixableAction: string | null;
  fixPrompt: string;
}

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

export interface DraftArtifact {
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

export interface PendingAction {
  actionToken: string;
  actionType: string;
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

export interface TraceStep {
  round: number;
  toolName: string;
  tier: number;
  ok: boolean;
  summary: string;
  latencyMs: number;
}

export interface FallbackTrailEntry {
  provider: string;
  model: string;
  ok: boolean;
  status?: number;
  error?: string;
  latencyMs: number;
}

interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  providerUsed?: string;
  modelUsed?: string;
  groundingStatus?: GroundingStatus;
  verifiedSnapshots?: VerifiedSnapshots;
  fallbackTrail?: FallbackTrailEntry[];
  traceSteps?: TraceStep[];
  createdDrafts?: DraftArtifact[];
  pendingActions?: PendingAction[];
  quickLinks?: QuickLinkPill[];
  tablePreviews?: TablePreviewCard[];
  latencyMs?: number;
  totalTokens?: number;
  isError?: boolean;
  errorCode?: string;
  retryPrompt?: string;
  retryPlaybookId?: PlaybookId;
}

interface SavedSession {
  id: string;
  title: string;
  provider: string;
  model: string;
  messages: Array<{ role: string; content: string; createdAt?: string; meta?: Record<string, any> }>;
  updated_at: string;
}

interface AuditLogEntry {
  id: string;
  session_id: string;
  admin_email: string | null;
  event_type: string;
  tool_name: string | null;
  tier: number | null;
  provider: string | null;
  model: string | null;
  ok: boolean;
  summary: string;
  created_at: string;
}

interface PlaybookItem {
  command: string;
  label: string;
  description: string;
  playbookId?: PlaybookId;
  prompt: string;
}

const PLAYBOOKS: PlaybookItem[] = [
  {
    command: '/ops-brief',
    label: 'Daily Ops Brief',
    description: 'Revenue, pending UTRs, low stock & unlinked kits',
    playbookId: 'morning_ops',
    prompt:
      'Give me today’s CraftoLearn Daily Ops Brief: revenue & order pulse, pending manual UTR reviews, low-stock items (<= 5), and any catalog health issues. Keep it executive with bullet points and bold INR totals.',
  },
  {
    command: '/seo-audit',
    label: 'SEO & Catalog Audit',
    description: 'Find missing photos, weak slugs & kit-to-lab drift',
    playbookId: 'catalog_audit',
    prompt:
      'Run a complete SEO & Catalog audit across products and projects. Flag missing photos, UUID slugs, thin descriptions, spare parts wrongly linked to labs, and kits missing Digital Lab sync.',
  },
  {
    command: '/revenue',
    label: 'Revenue Insights',
    description: '30-day INR revenue, AOV, Kit vs Part split & top SKUs',
    playbookId: 'revenue_insights',
    prompt:
      'Analyze the last 30 days of CraftoLearn store metrics: total revenue in INR, paid vs pending orders, AOV, Kit vs Spare Part split, and top SKUs.',
  },
  {
    command: '/draft-kit',
    label: 'Draft Project Kit',
    description: 'Create a complete kit draft + Digital Lab blueprint',
    prompt:
      'Draft a new DIY Electronics Project Kit for Indian engineering/school students: Smart Ultrasonic Parking Assistant using Arduino Uno (5V logic) with HC-SR04, buzzer, and LED bar. Include pricing (₹), MRP, BOM, wiring safety notes, and Digital Lab curriculum strictly as DRAFT.',
  },
  {
    command: '/draft-part',
    label: 'Draft Spare Part',
    description: 'Add a standalone component strictly unlinked from labs',
    prompt:
      'Draft a standalone Spare Part listing for ESP32-WROOM-32 DevKit V1 (30-pin Type-C, 3.3V logic). Include clear INR pricing, MRP, 3.3V safety notes, and save strictly as DRAFT with linkedProjectSlug = null.',
  },
  {
    command: '/restock-plan',
    label: 'Restock & Shipping Plan',
    description: 'Prioritize low stock & ₹999+ free-shipping bundles',
    prompt:
      'Analyze low-stock kits and spare parts, review recent order velocity, and propose a prioritized restock checklist plus 2–3 bundle ideas that cross the ₹999 free-shipping threshold.',
  },
  {
    command: '/inspect-db',
    label: 'Inspect Supabase DB',
    description: 'Live public schema tables, columns & row counts (read-only)',
    playbookId: 'inspect_db',
    prompt:
      'Inspect the live Supabase public database schema and summarize row counts across products, projects, orders, submissions, certificates, categories, users, and coupons.',
  },
  {
    command: '/review-submissions',
    label: 'Review Build Submissions',
    description: 'Pending V9 build photos, 5-day expiry & certificates',
    playbookId: 'review_submissions',
    prompt:
      'List all pending V9 student build photo submissions with 5-day expiry countdowns and issued certificates. Flag any urgent submissions expiring within 24 hours.',
  },
  {
    command: '/draft-kit-v9',
    label: 'Draft Kit + 5-Step Guide',
    description: 'Project Kit draft + Intro, Checklist, Code, Diagram & Submit',
    playbookId: 'draft_kit_v9',
    prompt:
      'Use draft_complete_kit_bundle to create a complete Project Kit draft (status="draft") with ALL 5 clean Learn Guide steps: 1. Intro, 2. Component Checklist, 3. Code (Arduino/ESP32), 4. Diagram (image wiring notes with 3.3V/5V safety), and 5. Submit (5-day expiring build photo for CL-CERT-* certificate).',
  },
  {
    command: '/diagnose-unlock',
    label: 'Diagnose Learn Unlock',
    description: 'Inspect why a student kit purchase is still locked in Learn',
    prompt:
      'Use diagnose_user_learn_unlock to check why a customer who bought a kit still sees Learn locked. Ask me for their email/UID or order ID if not provided.',
  },
];

function isSafeHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#0F172A]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1 py-0.5 rounded bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const isExternal = /^https?:\/\//i.test(linkMatch[2]);
        nodes.push(
          <a
            key={`${keyPrefix}-a-${idx}`}
            href={linkMatch[2]}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-[#0B5D2A] underline underline-offset-2 font-medium hover:text-[#1D4ED8]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = regex.lastIndex;
    idx++;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Zero-XSS React Markdown renderer (no dangerouslySetInnerHTML).
 */
const SafeMarkdown: React.FC<{ content: string }> = ({ content }) => {
  const blocks = useMemo(() => {
    const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
    const out: Array<{ type: string; lines: string[]; lang?: string }> = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim();
        const buf: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          buf.push(lines[i]);
          i++;
        }
        i++;
        out.push({ type: 'code', lines: buf, lang });
        continue;
      }

      if (/^\|.*\|$/.test(line.trim()) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
        const tableLines: string[] = [line];
        i += 2; // skip separator
        while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
          tableLines.push(lines[i]);
          i++;
        }
        out.push({ type: 'table', lines: tableLines });
        continue;
      }

      if (/^#{1,4}\s+/.test(line.trim())) {
        out.push({ type: 'heading', lines: [line.trim()] });
        i++;
        continue;
      }

      if (/^\s*[-*•]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
          i++;
        }
        out.push({ type: 'ul', lines: items });
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        out.push({ type: 'ol', lines: items });
        continue;
      }

      if (!line.trim()) {
        i++;
        continue;
      }

      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('```') &&
        !/^#{1,4}\s+/.test(lines[i].trim()) &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\|.*\|$/.test(lines[i].trim())
      ) {
        para.push(lines[i]);
        i++;
      }
      out.push({ type: 'p', lines: para });
    }
    return out;
  }, [content]);

  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed text-[#243229]">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={`b-${bIdx}`}
              className="overflow-x-auto rounded-lg border border-[#DCE9E1] bg-[#0F172A] p-3 text-[11px] font-mono text-[#EBF4EE]"
            >
              <code>{block.lines.join('\n')}</code>
            </pre>
          );
        }
        if (block.type === 'heading') {
          const raw = block.lines[0];
          const level = (raw.match(/^#+/) || ['#'])[0].length;
          const text = raw.replace(/^#+\s+/, '');
          const cls =
            level <= 2
              ? 'text-[14px] font-extrabold text-[#0F172A] pt-1'
              : 'text-[13px] font-bold text-[#0B5D2A] pt-0.5';
          return (
            <div key={`b-${bIdx}`} className={cls}>
              {renderInlineMarkdown(text, `h-${bIdx}`)}
            </div>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={`b-${bIdx}`} className="list-disc pl-4 space-y-1">
              {block.lines.map((item, idx) => (
                <li key={`ul-${bIdx}-${idx}`}>{renderInlineMarkdown(item, `ul-${bIdx}-${idx}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={`b-${bIdx}`} className="list-decimal pl-4 space-y-1">
              {block.lines.map((item, idx) => (
                <li key={`ol-${bIdx}-${idx}`}>{renderInlineMarkdown(item, `ol-${bIdx}-${idx}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === 'table') {
          const parseRow = (row: string) =>
            row
              .trim()
              .replace(/^\|/, '')
              .replace(/\|$/, '')
              .split('|')
              .map((c) => c.trim());
          const header = parseRow(block.lines[0]);
          const bodyRows = block.lines.slice(1).map(parseRow);
          return (
            <div key={`b-${bIdx}`} className="overflow-x-auto rounded-lg border border-[#E5E7EB]">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead className="bg-[#F7F8FA] border-b border-[#E5E7EB]">
                  <tr>
                    {header.map((cell, cIdx) => (
                      <th key={`th-${bIdx}-${cIdx}`} className="px-2.5 py-1.5 font-bold text-[#0F172A] whitespace-nowrap">
                        {renderInlineMarkdown(cell, `th-${bIdx}-${cIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] bg-white">
                  {bodyRows.map((row, rIdx) => (
                    <tr key={`tr-${bIdx}-${rIdx}`}>
                      {row.map((cell, cIdx) => (
                        <td key={`td-${bIdx}-${rIdx}-${cIdx}`} className="px-2.5 py-1.5 text-[#37463C] align-top">
                          {renderInlineMarkdown(cell, `td-${bIdx}-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={`b-${bIdx}`} className="whitespace-pre-wrap break-words">
            {renderInlineMarkdown(block.lines.join('\n'), `p-${bIdx}`)}
          </p>
        );
      })}
    </div>
  );
};

function formatInr(amount?: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—';
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatDiffVal(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export interface AdminAiCopilotProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  onNavigateTab: (tab: string, entityId?: string) => void;
  onDataChanged: () => void;
  onProviderReadyChange?: (ready: boolean) => void;
  seedPrompt?: string | null;
  onSeedPromptConsumed?: () => void;
}

export const AdminAiCopilot: React.FC<AdminAiCopilotProps> = ({
  isOpen,
  onClose,
  activeTab,
  onNavigateTab,
  onDataChanged,
  onProviderReadyChange,
  seedPrompt,
  onSeedPromptConsumed,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<'chat' | 'history' | 'audit'>('chat');

  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [manifestVersion, setManifestVersion] = useState<string>('v9.2');
  const [registeredToolCount, setRegisteredToolCount] = useState<number>(0);
  const [selectedChoice, setSelectedChoice] = useState<string>('auto::auto');
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [lastToolContext, setLastToolContext] = useState<Record<string, any> | undefined>(undefined);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [testingProviders, setTestingProviders] = useState(false);
  const [providerTestResults, setProviderTestResults] = useState<ProviderTestResult[] | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingPanel, setLoadingPanel] = useState(false);

  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionStates, setActionStates] = useState<
    Record<string, { status: 'idle' | 'loading' | 'executed' | 'dismissed' | 'error'; message?: string }>
  >({});

  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const modelSelectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    let active = true;
    const loadProviders = async () => {
      try {
        const res = await apiRequest<{
          ok: boolean;
          data: {
            providers: ProviderInfo[];
            anyConfigured: boolean;
            manifestVersion?: string;
            registeredToolCount?: number;
          };
        }>('/api/admin/ai-agent/providers', { authRequired: true });
        if (!active) return;
        const list = res?.data?.providers || [];
        setProviders(list);
        if (res?.data?.manifestVersion) {
          setManifestVersion(res.data.manifestVersion);
        }
        if (typeof res?.data?.registeredToolCount === 'number') {
          setRegisteredToolCount(res.data.registeredToolCount);
        }
        onProviderReadyChange?.(Boolean(res?.data?.anyConfigured ?? list.some((p) => p.configured)));
      } catch {
        if (!active) return;
        onProviderReadyChange?.(false);
      }
    };
    void loadProviders();
    return () => {
      active = false;
    };
  }, [isOpen, onProviderReadyChange]);

  useEffect(() => {
    if (isOpen && viewMode === 'chat') {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, viewMode]);

  useEffect(() => {
    if (isOpen && seedPrompt && seedPrompt.trim()) {
      setInput(seedPrompt.trim());
      setViewMode('chat');
      onSeedPromptConsumed?.();
      const timer = window.setTimeout(() => inputRef.current?.focus(), 100);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, seedPrompt, onSeedPromptConsumed]);

  useEffect(() => {
    if (isOpen && viewMode === 'chat') {
      endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, isOpen, viewMode]);

  const loadSessions = async () => {
    setLoadingPanel(true);
    try {
      const res = await apiRequest<{ ok: boolean; data: { sessions: SavedSession[] } }>(
        '/api/admin/ai-agent/sessions',
        { authRequired: true }
      );
      setSessions(res?.data?.sessions || []);
    } catch {
      setSessions([]);
    } finally {
      setLoadingPanel(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoadingPanel(true);
    try {
      const res = await apiRequest<{ ok: boolean; data: { logs: AuditLogEntry[] } }>(
        '/api/admin/ai-agent/audit',
        { authRequired: true }
      );
      setAuditLogs(res?.data?.logs || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setLoadingPanel(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (viewMode === 'history') void loadSessions();
    if (viewMode === 'audit') void loadAuditLogs();
  }, [isOpen, viewMode]);

  const slashSuggestions = useMemo(() => {
    const trimmed = input.trim().toLowerCase();
    if (!trimmed.startsWith('/')) return [];
    return PLAYBOOKS.filter(
      (p) => p.command.includes(trimmed) || p.label.toLowerCase().includes(trimmed.slice(1))
    );
  }, [input]);

  const handleNewChat = () => {
    setSessionId(undefined);
    setMessages([]);
    setLastToolContext(undefined);
    setActionStates({});
    setViewMode('chat');
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleOpenSession = (session: SavedSession) => {
    setSessionId(session.id);
    const hydrated: CopilotMessage[] = (session.messages || []).map((m, idx) => ({
      id: `${session.id}-${idx}`,
      role: m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content || ''),
      createdAt: m.createdAt || session.updated_at,
      providerUsed: m.meta?.providerUsed || session.provider,
      modelUsed: m.meta?.modelUsed || session.model,
      groundingStatus: m.meta?.groundingStatus,
      verifiedSnapshots: m.meta?.verifiedSnapshots,
      traceSteps: m.meta?.traceSteps || [],
      createdDrafts: m.meta?.createdDrafts || [],
      pendingActions: m.meta?.pendingActions || [],
      quickLinks: m.meta?.quickLinks || [],
      tablePreviews: m.meta?.tablePreviews || m.meta?.verifiedSnapshots?.tablePreviews || [],
    }));
    setMessages(hydrated);
    setViewMode('chat');
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await apiRequest(`/api/admin/ai-agent/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        authRequired: true,
      });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (sessionId === id) {
        setSessionId(undefined);
        setMessages([]);
        setLastToolContext(undefined);
      }
    } catch {
      // Ignore silently
    }
  };

  const handleTestProviders = async () => {
    if (testingProviders) return;
    setShowDiagnostics(true);
    setTestingProviders(true);
    const [selProvider, selModel] = selectedChoice.split('::');
    const body =
      selProvider && selProvider !== 'auto'
        ? { provider: selProvider, model: selModel && selModel !== 'auto' ? selModel : undefined }
        : { provider: 'all' };
    try {
      const res = await apiRequest<{ ok: boolean; data: { results: ProviderTestResult[] } }>(
        '/api/admin/ai-agent/test-provider',
        {
          method: 'POST',
          authRequired: true,
          body: JSON.stringify(body),
        }
      );
      setProviderTestResults(res?.data?.results || []);
    } catch (err: any) {
      setProviderTestResults([
        {
          ok: false,
          provider: 'system',
          model: 'check',
          latencyMs: 0,
          supportsTools: false,
          error: err?.message || 'Unable to run provider diagnostics.',
        },
      ]);
    } finally {
      setTestingProviders(false);
    }
  };

  const sendMessage = async (rawPrompt?: string, playbookId?: PlaybookId) => {
    const text = String(rawPrompt ?? input).trim();
    if (!text || sending) return;

    const [provider, model] = selectedChoice.split('::');
    const userMsg: CopilotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const historyPayload = messages
      .filter((m) => !m.isError)
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setViewMode('chat');
    setSending(true);

    try {
      const res = await apiRequest<{
        ok: boolean;
        data: {
          sessionId: string;
          replyMarkdown: string;
          providerUsed: string;
          modelUsed: string;
          groundingStatus?: GroundingStatus;
          verifiedSnapshots?: VerifiedSnapshots;
          lastToolContext?: Record<string, any>;
          fallbackTrail?: FallbackTrailEntry[];
          traceSteps?: TraceStep[];
          createdDrafts?: DraftArtifact[];
          pendingActions?: PendingAction[];
          quickLinks?: QuickLinkPill[];
          tablePreviews?: TablePreviewCard[];
          usage?: { totalLatencyMs: number; totalTokens: number };
        };
      }>('/api/admin/ai-agent/chat', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({
          sessionId,
          message: text,
          playbookId,
          provider: provider || 'auto',
          model: model || 'auto',
          context: { activeTab },
          lastToolContext,
          history: historyPayload,
        }),
      });

      const payload = res.data;
      setSessionId(payload.sessionId);
      if (payload.lastToolContext) {
        setLastToolContext(payload.lastToolContext);
      }

      const assistantMsg: CopilotMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: payload.replyMarkdown || 'Completed.',
        createdAt: new Date().toISOString(),
        providerUsed: payload.providerUsed,
        modelUsed: payload.modelUsed,
        groundingStatus: payload.groundingStatus,
        verifiedSnapshots: payload.verifiedSnapshots,
        fallbackTrail: payload.fallbackTrail || [],
        traceSteps: payload.traceSteps || [],
        createdDrafts: payload.createdDrafts || [],
        pendingActions: payload.pendingActions || [],
        quickLinks: payload.quickLinks || [],
        tablePreviews: payload.tablePreviews || payload.verifiedSnapshots?.tablePreviews || [],
        latencyMs: payload.usage?.totalLatencyMs,
        totalTokens: payload.usage?.totalTokens,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if ((payload.createdDrafts || []).length > 0) {
        onDataChanged();
      }
    } catch (err: any) {
      const apiErrData = err instanceof ApiError && err.data && typeof err.data === 'object' ? (err.data as any) : null;
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content:
            err?.message ||
            'Unable to reach CraftoLearn Admin Copilot. Check your provider API keys in Vercel environment settings.',
          createdAt: new Date().toISOString(),
          isError: true,
          errorCode: apiErrData?.code,
          fallbackTrail: Array.isArray(apiErrData?.fallbackTrail) ? apiErrData.fallbackTrail : [],
          traceSteps: Array.isArray(apiErrData?.traceSteps) ? apiErrData.traceSteps : [],
          retryPrompt: text,
          retryPlaybookId: playbookId,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAction = async (proposal: PendingAction) => {
    const key = proposal.actionToken;
    setActionStates((prev) => ({ ...prev, [key]: { status: 'loading' } }));
    try {
      const res = await apiRequest<{ ok: boolean; data: { executed: boolean; summary: string } }>(
        '/api/admin/ai-agent/confirm-action',
        {
          method: 'POST',
          authRequired: true,
          body: JSON.stringify({ actionToken: proposal.actionToken, sessionId }),
        }
      );
      setActionStates((prev) => ({
        ...prev,
        [key]: { status: 'executed', message: res?.data?.summary || 'Change applied live.' },
      }));
      onDataChanged();
    } catch (err: any) {
      setActionStates((prev) => ({
        ...prev,
        [key]: { status: 'error', message: err?.message || 'Action failed or token expired.' },
      }));
    }
  };

  const handleDismissAction = (proposal: PendingAction) => {
    setActionStates((prev) => ({
      ...prev,
      [proposal.actionToken]: { status: 'dismissed', message: 'Dismissed — no changes applied.' },
    }));
  };

  const handleCopyMarkdown = async (msg: CopilotMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadMarkdown = (msg: CopilotMessage) => {
    const blob = new Blob([msg.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `craftolearn-ops-report-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  const anyConfigured = providers.some((p) => p.configured);
  const drawerWidthClass = expanded
    ? 'w-[94vw] max-w-5xl'
    : 'w-full sm:w-[480px] lg:w-[540px]';

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="CraftoLearn Admin Copilot">
      {/* Subtle Backdrop */}
      <div
        className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div
        className={`relative z-10 h-[100dvh] max-h-[100dvh] bg-white border-l border-[#E5E7EB] shadow-2xl flex flex-col transition-all duration-200 ${drawerWidthClass}`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#0B5D2A] text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-extrabold text-[#0F172A] truncate">
                  CraftoLearn Copilot
                </h2>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    anyConfigured ? 'bg-[#4D9A1D]' : 'bg-amber-400'
                  }`}
                  title={
                    anyConfigured
                      ? 'Multi-provider AI ready'
                      : 'No AI provider keys detected in server environment'
                  }
                />
              </div>
              <p className="text-[10px] font-medium text-[#334155] truncate">
                Context: <span className="font-mono text-[#0B5D2A]">{activeTab}</span> · 4-Tier Guarded Ops
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#334155] hover:text-[#0B5D2A] hover:bg-[#F7F8FA] cursor-pointer"
              title="New conversation"
              aria-label="New conversation"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'history' ? 'chat' : 'history'))}
              className={`p-1.5 rounded-lg border cursor-pointer ${
                viewMode === 'history'
                  ? 'border-[#0B5D2A] bg-[#EFF6FF] text-[#0B5D2A]'
                  : 'border-[#E5E7EB] text-[#334155] hover:text-[#0B5D2A] hover:bg-[#F7F8FA]'
              }`}
              title="Saved sessions"
              aria-label="Saved sessions"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'audit' ? 'chat' : 'audit'))}
              className={`p-1.5 rounded-lg border cursor-pointer ${
                viewMode === 'audit'
                  ? 'border-[#0B5D2A] bg-[#EFF6FF] text-[#0B5D2A]'
                  : 'border-[#E5E7EB] text-[#334155] hover:text-[#0B5D2A] hover:bg-[#F7F8FA]'
              }`}
              title="AI Audit Log"
              aria-label="AI Audit Log"
            >
              <ShieldAlert className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="hidden sm:inline-flex p-1.5 rounded-lg border border-[#E5E7EB] text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer"
              title={expanded ? 'Compact drawer' : 'Expand full workspace'}
              aria-label={expanded ? 'Compact drawer' : 'Expand full workspace'}
            >
              {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] cursor-pointer"
              title="Close Copilot (Esc)"
              aria-label="Close Copilot"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Provider / Model Switcher Bar */}
        <div className="px-4 py-2 border-b border-[#E5E7EB] bg-[#F7F8FA] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#334155] shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#0B5D2A]" />
            <span>Model</span>
          </div>
          <select
            ref={modelSelectRef}
            value={selectedChoice}
            onChange={(e) => setSelectedChoice(e.target.value)}
            aria-label="Select AI provider and model"
            className="flex-1 min-w-0 max-w-[290px] h-7 px-2 rounded-lg border border-[#DCE9E1] bg-white text-[11px] font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B5D2A]/20"
          >
            <option value="auto::auto">Auto (Smart Route + Failover)</option>
            {providers.map((provider) => (
              <optgroup
                key={provider.id}
                label={`${provider.name} (${provider.models.length})${provider.configured ? '' : ` — Set ${provider.envVar} in Vercel`}`}
              >
                {provider.models.map((m) => (
                  <option
                    key={`${provider.id}::${m.id}`}
                    value={`${provider.id}::${m.id}`}
                    disabled={!provider.configured}
                    title={!provider.configured ? `Set ${provider.envVar} in Vercel` : `${provider.name} · ${m.badge || m.tier}`}
                  >
                    {m.label} [{m.badge || m.tier}]{!provider.configured ? ' [Not configured]' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleTestProviders()}
            disabled={testingProviders}
            title="Test configured AI provider keys and function-calling health"
            className="h-7 px-2 rounded-lg border border-[#DCE9E1] bg-white hover:bg-[#EFF6FF] text-[10px] font-bold text-[#0B5D2A] inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
          >
            {testingProviders ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Activity className="w-3 h-3" />
            )}
            <span>Test APIs</span>
          </button>
        </div>

        {/* Provider Connectivity Diagnostics Panel */}
        {showDiagnostics && (
          <div className="px-4 py-2.5 border-b border-[#DCE9E1] bg-white space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F172A]">
                Provider &amp; Tool-Call Health
              </span>
              <button
                type="button"
                onClick={() => setShowDiagnostics(false)}
                className="text-[10px] font-bold text-[#334155] hover:text-[#0F172A] cursor-pointer"
              >
                Hide
              </button>
            </div>
            {testingProviders ? (
              <div className="text-[11px] text-[#334155] flex items-center gap-1.5 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B5D2A]" />
                <span>Pinging configured LLM APIs with tool-call schema check...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto">
                {(providerTestResults || []).map((r) => (
                  <div
                    key={`${r.provider}-${r.model}`}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] flex items-center justify-between gap-2 ${
                      r.ok
                        ? 'border-[#DCE9E1] bg-[#F7F8FA] text-[#0F172A]'
                        : 'border-red-200 bg-red-50/70 text-red-900'
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-bold uppercase">{r.provider}</span>
                      <span className="text-[#334155] ml-1.5 font-mono">{r.model}</span>
                      {r.error && <span className="block text-red-700 truncate">{r.error}</span>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono font-bold">
                      {r.ok ? (
                        <>
                          <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#0B5D2A]">
                            {r.supportsTools ? 'Tools OK' : 'Text Only'}
                          </span>
                          <span className="text-[#334155]">{r.latencyMs}ms</span>
                        </>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800">FAIL</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-[#FAFBF9]">
          {viewMode === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                  Saved Ops Sessions
                </h3>
                <button
                  type="button"
                  onClick={() => setViewMode('chat')}
                  className="text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
                >
                  Back to Chat
                </button>
              </div>
              {loadingPanel ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#334155]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B5D2A]" />
                  <span>Loading sessions...</span>
                </div>
              ) : sessions.length === 0 ? (
                <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white text-center text-xs text-[#334155]">
                  No saved threads yet. Start a conversation to keep history across reloads.
                </div>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl border border-[#E5E7EB] bg-white hover:border-[#0B5D2A]/40 transition-colors flex items-start justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenSession(s)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#0F172A] truncate">{s.title}</div>
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-[#334155] font-mono">
                          <span>{s.provider}</span>
                          <span>·</span>
                          <span>{formatTimestamp(s.updated_at)}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(s.id)}
                        className="p-1 text-[#829086] hover:text-red-600 cursor-pointer"
                        aria-label="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {viewMode === 'audit' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                  Recent AI Audit Log
                </h3>
                <button
                  type="button"
                  onClick={() => setViewMode('chat')}
                  className="text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
                >
                  Back to Chat
                </button>
              </div>
              {loadingPanel ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#334155]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B5D2A]" />
                  <span>Loading audit logs...</span>
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white text-center text-xs text-[#334155]">
                  No audit entries recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl border border-[#E5E7EB] bg-white space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#0F172A] truncate">
                          {log.tool_name || log.event_type}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            log.ok
                              ? 'bg-[#EFF6FF] text-[#0B5D2A]'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {log.tier ? `T${log.tier}` : log.ok ? 'OK' : 'ERR'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#37463C] leading-snug">{log.summary}</p>
                      <div className="text-[10px] text-[#7A877E] font-mono flex items-center gap-2">
                        <span>{log.provider || 'system'}</span>
                        <span>·</span>
                        <span>{formatTimestamp(log.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {viewMode === 'chat' && (
            <>
              {messages.length === 0 && (
                <div className="space-y-4 py-4">
                  <div className="p-4 rounded-2xl border border-[#DCE9E1] bg-white space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#0B5D2A] text-white text-[10px] font-bold tracking-wide">
                        OPS AGENT
                      </span>
                      <span className="text-[11px] font-semibold text-[#334155]">
                        English &amp; Hinglish Ready
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Ask anything about CraftoLearn live data or draft kits safely.
                    </h3>
                    <p className="text-xs text-[#334155] leading-relaxed">
                      Tier 1 reads run automatically. Tier 2 saves strictly as drafts. Tier 3 live mutations always ask for confirmation with a Before → After diff. UTR approvals, refunds, and deletes remain locked to manual review.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[10px] font-extrabold text-[#334155] uppercase tracking-wider px-0.5">
                      1-Click Ops Playbooks
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {PLAYBOOKS.map((pb) => (
                        <button
                          key={pb.command}
                          type="button"
                          onClick={() => void sendMessage(pb.prompt, pb.playbookId)}
                          className="p-3 rounded-xl border border-[#E5E7EB] bg-white hover:border-[#0B5D2A] hover:bg-[#F7F8FA] text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#0F172A]">{pb.label}</span>
                              <span className="text-[10px] font-mono text-[#0B5D2A]">{pb.command}</span>
                            </div>
                            <p className="text-[11px] text-[#334155] truncate">{pb.description}</p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-[#0B5D2A] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[#0B5D2A] text-white px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="w-full space-y-2.5">
                      {/* Server-Verified Grounding Badge */}
                      {!msg.isError && msg.groundingStatus && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {msg.groundingStatus === 'verified_db' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>
                                Verified Live DB · {(msg.traceSteps || []).length} tool
                                {(msg.traceSteps || []).length === 1 ? '' : 's'}
                                {typeof msg.latencyMs === 'number'
                                  ? ` · ${(msg.latencyMs / 1000).toFixed(1)}s`
                                  : ''}
                              </span>
                            </span>
                          ) : msg.groundingStatus === 'draft_created' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] text-[10px] font-bold">
                              <span>
                                Draft Saved · {(msg.traceSteps || []).length} tool
                                {(msg.traceSteps || []).length === 1 ? '' : 's'}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] text-[#334155] text-[10px] font-semibold">
                              <span>General Chat (No DB query)</span>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Compact Verified Live DB KPI & Issue Card (ABOVE AI Commentary) */}
                      {!msg.isError && msg.verifiedSnapshots?.catalogAudit && (
                        <div className="rounded-xl border border-[#DCE9E1] bg-white p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B5D2A]">
                              Verified Live Catalog Snapshot
                            </span>
                            <span className="text-[10px] font-mono text-[#334155]">
                              {msg.verifiedSnapshots.catalogAudit.drafts} draft(s)
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.catalogAudit.totalProducts}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Products</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0B5D2A]">
                                {msg.verifiedSnapshots.catalogAudit.totalKits}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Kits</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.catalogAudit.totalParts}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Parts</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.catalogAudit.totalProjects}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Labs</div>
                            </div>
                          </div>

                          {msg.verifiedSnapshots.catalogAudit.issues.length > 0 && (
                            <div className="space-y-1.5 pt-1 border-t border-[#F0F4F1]">
                              <div className="text-[10px] font-bold text-[#37463C]">
                                Detected Issues ({msg.verifiedSnapshots.catalogAudit.issues.length})
                              </div>
                              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                                {msg.verifiedSnapshots.catalogAudit.issues.slice(0, 10).map((issue) => (
                                  <div
                                    key={issue.id}
                                    className="rounded-lg border border-[#E5E7EB] bg-[#FAFBF9] px-2.5 py-2 flex items-start justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-mono text-[10px] font-extrabold text-[#0F172A]">
                                          #{issue.index}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                            issue.severity === 'high'
                                              ? 'bg-red-100 text-red-800'
                                              : issue.severity === 'medium'
                                              ? 'bg-amber-100 text-amber-900'
                                              : 'bg-[#EFF6FF] text-[#0B5D2A]'
                                          }`}
                                        >
                                          {issue.issueCode}
                                        </span>
                                        <span className="text-[11px] font-bold text-[#0F172A] truncate">
                                          {issue.name}
                                        </span>
                                        {issue.sku && (
                                          <span className="font-mono text-[9px] text-[#334155]">
                                            {issue.sku}
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-0.5 text-[10px] text-[#47564C] leading-snug">
                                        {issue.detail}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={sending}
                                      onClick={() => void sendMessage(issue.fixPrompt)}
                                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0B5D2A] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      <Wrench className="w-2.5 h-2.5" />
                                      <span>Fix with AI</span>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {!msg.isError && msg.verifiedSnapshots?.storeMetrics && (
                        <div className="rounded-xl border border-[#DCE9E1] bg-white p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B5D2A]">
                              Verified Revenue ({msg.verifiedSnapshots.storeMetrics.windowDays}d)
                            </span>
                            <span className="text-[10px] font-mono text-[#334155]">
                              AOV {formatInr(msg.verifiedSnapshots.storeMetrics.aovInr)}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0B5D2A]">
                                {formatInr(msg.verifiedSnapshots.storeMetrics.totalRevenueInr)}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Revenue</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.storeMetrics.paidOrders}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Paid Orders</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.storeMetrics.pendingOrders}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Pending</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {!msg.isError && msg.verifiedSnapshots?.pendingOps && (
                        <div className="rounded-xl border border-[#DCE9E1] bg-white p-3 space-y-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B5D2A] block">
                            Verified Live Ops Queue
                          </span>
                          <div className="grid grid-cols-4 gap-1.5">
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.pendingOps.pendingManualUtrs}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">UTRs</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0B5D2A]">
                                {msg.verifiedSnapshots.pendingOps.ordersToPackAndShip}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">To Ship</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.pendingOps.lowStockCount}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Low Stock</div>
                            </div>
                            <div className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] px-2 py-1.5 text-center">
                              <div className="text-xs font-mono font-extrabold text-[#0F172A]">
                                {msg.verifiedSnapshots.pendingOps.outOfStockCount}
                              </div>
                              <div className="text-[9px] font-semibold text-[#334155]">Out Stock</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Compact Live Supabase Table Preview Cards (V3) */}
                      {!msg.isError &&
                        (msg.tablePreviews || msg.verifiedSnapshots?.tablePreviews || []).map((tp) => (
                          <div
                            key={tp.id}
                            className="rounded-xl border border-[#DCE9E1] bg-white p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Database className="w-3.5 h-3.5 text-[#0B5D2A] shrink-0" />
                                <span className="text-[11px] font-extrabold text-[#0F172A] truncate">
                                  {tp.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] text-[9px] font-bold">
                                  Verified Live Supabase
                                </span>
                                <span className="text-[10px] font-mono text-[#334155]">
                                  {tp.returnedCount}/{tp.totalCount} row{tp.totalCount === 1 ? '' : 's'}
                                </span>
                              </div>
                            </div>

                            {tp.querySummary && (
                              <div className="text-[10px] font-mono text-[#334155] truncate">
                                {tp.querySummary}
                                {tp.redactedFields.length > 0
                                  ? ` · redacted: ${tp.redactedFields.join(', ')}`
                                  : ''}
                              </div>
                            )}

                            {tp.rows.length > 0 && tp.columns.length > 0 ? (
                              <div className="overflow-x-auto max-h-56 overflow-y-auto rounded-lg border border-[#E5E7EB]">
                                <table className="w-full text-left text-[10px] border-collapse">
                                  <thead className="bg-[#F7F8FA] border-b border-[#E5E7EB] sticky top-0">
                                    <tr>
                                      {tp.columns.map((col) => (
                                        <th
                                          key={col}
                                          className="px-2 py-1 font-mono font-bold text-[#0F172A] whitespace-nowrap"
                                        >
                                          {col}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#EEF2EF] bg-white">
                                    {tp.rows.map((row, rIdx) => (
                                      <tr key={`${tp.id}-r-${rIdx}`}>
                                        {tp.columns.map((col) => (
                                          <td
                                            key={`${tp.id}-r-${rIdx}-${col}`}
                                            className="px-2 py-1 font-mono text-[#37463C] whitespace-nowrap max-w-[180px] truncate"
                                            title={formatDiffVal(row?.[col])}
                                          >
                                            {formatDiffVal(row?.[col])}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div className="text-[10px] text-[#334155] italic">No rows returned.</div>
                            )}
                          </div>
                        ))}

                      <div
                        className={`rounded-2xl rounded-tl-sm border px-4 py-3 space-y-2 ${
                          msg.isError
                            ? 'border-red-200 bg-red-50/70'
                            : 'border-[#E5E7EB] bg-white'
                        }`}
                      >
                        <SafeMarkdown content={msg.content} />

                        {msg.isError && (
                          <div className="pt-2 border-t border-red-200/80 space-y-2">
                            {msg.fallbackTrail && msg.fallbackTrail.length > 0 && (
                              <div className="text-[10px] font-mono text-red-900 bg-white/80 border border-red-200 rounded-lg px-2.5 py-1.5 space-y-0.5">
                                {msg.fallbackTrail.map((f, idx) => (
                                  <div key={`err-trail-${idx}`} className="truncate">
                                    • {f.provider}/{f.model}: {f.ok ? 'OK' : `${f.status || 'ERR'} — ${f.error || 'Failed'}`}
                                  </div>
                                ))}
                              </div>
                            )}
                            <div className="flex items-center gap-2 flex-wrap">
                              {msg.retryPrompt && (
                                <button
                                  type="button"
                                  disabled={sending}
                                  onClick={() => void sendMessage(msg.retryPrompt, msg.retryPlaybookId)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B5D2A] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Retry</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChoice('auto::auto');
                                  modelSelectRef.current?.focus();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-900 text-[11px] font-bold cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Switch Model</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {!msg.isError && (
                          <div className="pt-2 border-t border-[#F0F4F1] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => void handleCopyMarkdown(msg)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E5E7EB] text-[10px] font-bold text-[#334155] hover:text-[#0B5D2A] hover:bg-[#F7F8FA] cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#4D9A1D]" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy MD</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadMarkdown(msg)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E5E7EB] text-[10px] font-bold text-[#334155] hover:text-[#0B5D2A] hover:bg-[#F7F8FA] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>.md</span>
                              </button>
                            </div>
                            {msg.totalTokens ? (
                              <span className="text-[10px] font-mono text-[#7A877E]">
                                {msg.totalTokens.toLocaleString()} tok
                              </span>
                            ) : null}
                          </div>
                        )}
                      </div>

                      {/* Collapsible Agent Trace Pill */}
                      {(msg.providerUsed || (msg.traceSteps && msg.traceSteps.length > 0)) && (
                        <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTraces((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] font-semibold text-[#47564C] hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0 truncate">
                              <span className="font-mono font-bold text-[#0B5D2A]">
                                {msg.providerUsed}
                              </span>
                              <span className="text-[#7A877E] truncate">{msg.modelUsed}</span>
                              {msg.traceSteps && msg.traceSteps.length > 0 && (
                                <span className="text-[#334155]">
                                  · {msg.traceSteps.length} tool{msg.traceSteps.length === 1 ? '' : 's'}
                                </span>
                              )}
                              {typeof msg.latencyMs === 'number' && (
                                <span className="font-mono text-[#7A877E]">
                                  · {(msg.latencyMs / 1000).toFixed(1)}s
                                </span>
                              )}
                            </div>
                            {expandedTraces[msg.id] ? (
                              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>

                          {expandedTraces[msg.id] && (
                            <div className="px-3 py-2 border-t border-[#E5E7EB] bg-white space-y-1.5 text-[10px]">
                              {msg.fallbackTrail && msg.fallbackTrail.length > 1 && (
                                <div className="pb-1.5 mb-1.5 border-b border-[#F0F4F1] text-amber-800 bg-amber-50/60 px-2 py-1 rounded">
                                  Failover trail:{' '}
                                  {msg.fallbackTrail
                                    .map((f) => `${f.provider}/${f.model} (${f.ok ? 'OK' : f.status || 'ERR'})`)
                                    .join(' → ')}
                                </div>
                              )}
                              {(msg.traceSteps || []).length === 0 ? (
                                <span className="text-[#7A877E]">Direct reasoning (no tools called).</span>
                              ) : (
                                (msg.traceSteps || []).map((t, idx) => (
                                  <div key={`${msg.id}-t-${idx}`} className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <span className="font-mono font-bold text-[#0F172A]">
                                        R{t.round} · {t.toolName}
                                      </span>
                                      <span className="ml-1.5 text-[#334155]">{t.summary}</span>
                                    </div>
                                    <span
                                      className={`font-mono shrink-0 ${
                                        t.ok ? 'text-[#0B5D2A]' : 'text-red-600'
                                      }`}
                                    >
                                      {t.latencyMs}ms
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Tier-2 Draft Artifact Cards */}
                      {(msg.createdDrafts || []).map((draft) => (
                        <div
                          key={`${draft.entityType}-${draft.id}`}
                          className="rounded-xl border border-[#DCE9E1] bg-white p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] text-[10px] font-bold uppercase">
                                  DRAFT · {draft.entityType.replace('_', ' ')}
                                </span>
                                {draft.sku && (
                                  <span className="text-[10px] font-mono text-[#334155]">{draft.sku}</span>
                                )}
                              </div>
                              <div className="mt-1 text-xs font-extrabold text-[#0F172A]">
                                {draft.title}
                              </div>
                              {draft.slug && (
                                <div className="text-[10px] font-mono text-[#334155] truncate">
                                  /{draft.slug}
                                </div>
                              )}
                            </div>
                            {(draft.price !== undefined || draft.mrp !== undefined) && (
                              <div className="text-right font-mono shrink-0">
                                <div className="text-xs font-extrabold text-[#0B5D2A]">
                                  {formatInr(draft.price)}
                                </div>
                                {draft.mrp ? (
                                  <div className="text-[10px] text-[#7A877E] line-through">
                                    {formatInr(draft.mrp)}
                                  </div>
                                ) : null}
                              </div>
                            )}
                          </div>

                          {draft.warnings && draft.warnings.length > 0 && (
                            <div className="space-y-1 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              {draft.warnings.map((w, idx) => (
                                <div key={idx} className="flex items-start gap-1.5">
                                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                                  <span>{w}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onNavigateTab(draft.editorTab, draft.entityId || draft.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer"
                          >
                            <span>Open in Editor</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {/* Tier-3 Confirm-Gated Mutation Cards */}
                      {(msg.pendingActions || []).map((proposal) => {
                        const state = actionStates[proposal.actionToken] || { status: 'idle' };
                        const diffKeys = Array.from(
                          new Set([
                            ...Object.keys(proposal.before || {}),
                            ...Object.keys(proposal.after || {}),
                          ])
                        );
                        return (
                          <div
                            key={proposal.actionToken}
                            className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px] font-bold uppercase">
                                    Confirm Required · Tier 3
                                  </span>
                                </div>
                                <h4 className="mt-1 text-xs font-extrabold text-[#0F172A]">
                                  {proposal.title}
                                </h4>
                                <p className="text-[11px] text-[#47564C]">{proposal.summary}</p>
                              </div>
                              <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                            </div>

                            {diffKeys.length > 0 && (
                              <div className="rounded-lg border border-amber-200 bg-white overflow-hidden">
                                <table className="w-full text-[10px] border-collapse">
                                  <thead className="bg-amber-50/60 border-b border-amber-200 text-amber-900">
                                    <tr>
                                      <th className="text-left px-2 py-1 font-bold">Field</th>
                                      <th className="text-left px-2 py-1 font-bold">Before</th>
                                      <th className="text-left px-2 py-1 font-bold">After</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-amber-100">
                                    {diffKeys.map((k) => (
                                      <tr key={k}>
                                        <td className="px-2 py-1 font-mono text-[#334155]">{k}</td>
                                        <td className="px-2 py-1 font-mono text-[#7A877E]">
                                          {formatDiffVal(proposal.before?.[k])}
                                        </td>
                                        <td className="px-2 py-1 font-mono font-bold text-[#0B5D2A]">
                                          {formatDiffVal(proposal.after?.[k])}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {proposal.warnings && proposal.warnings.length > 0 && (
                              <div className="text-[10px] text-amber-900 space-y-0.5">
                                {proposal.warnings.map((w, idx) => (
                                  <div key={idx}>• {w}</div>
                                ))}
                              </div>
                            )}

                            {state.status === 'executed' ? (
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B5D2A] bg-[#EFF6FF] border border-[#DCE9E1] rounded-lg px-2.5 py-2">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{state.message}</span>
                              </div>
                            ) : state.status === 'dismissed' ? (
                              <div className="text-[11px] font-medium text-[#334155] px-1">
                                {state.message}
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {state.status === 'error' && (
                                  <div className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                                    {state.message}
                                  </div>
                                )}
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={state.status === 'loading'}
                                    onClick={() => void handleConfirmAction(proposal)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B5D2A] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    {state.status === 'loading' ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5" />
                                    )}
                                    <span>Confirm &amp; Apply</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={state.status === 'loading'}
                                    onClick={() => handleDismissAction(proposal)}
                                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-[#47564C] text-[11px] font-bold cursor-pointer"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Tier-4 Deep-Link Pills */}
                      {msg.quickLinks && msg.quickLinks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.quickLinks.map((ql, idx) => (
                            <button
                              key={`${msg.id}-ql-${idx}`}
                              type="button"
                              onClick={() => onNavigateTab(ql.tab, ql.entityId)}
                              title={ql.reason}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                ql.riskLevel === 'high'
                                  ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                                  : 'border-[#DCE9E1] bg-white text-[#0B5D2A] hover:bg-[#EFF6FF]'
                              }`}
                            >
                              {ql.riskLevel === 'high' && <ShieldAlert className="w-3 h-3" />}
                              <span>{ql.label}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="rounded-2xl border border-[#DCE9E1] bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-[#334155]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B5D2A]" />
                  <span>Thinking &amp; querying live store tools...</span>
                </div>
              )}

              <div ref={endOfMessagesRef} />
            </>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-[#E5E7EB] bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 shrink-0 relative">
          {slashSuggestions.length > 0 && viewMode === 'chat' && (
            <div className="absolute bottom-full left-3 right-3 mb-1.5 rounded-xl border border-[#DCE9E1] bg-white shadow-lg overflow-hidden z-20">
              {slashSuggestions.map((pb) => (
                <button
                  key={pb.command}
                  type="button"
                  onClick={() => void sendMessage(pb.prompt, pb.playbookId)}
                  className="w-full px-3 py-2 text-left hover:bg-[#F7F8FA] border-b last:border-b-0 border-[#F0F4F1] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <span className="text-[11px] font-mono font-bold text-[#0B5D2A]">
                      {pb.command}
                    </span>
                    <span className="ml-2 text-[11px] text-[#37463C]">{pb.label}</span>
                  </div>
                  <span className="text-[10px] text-[#7A877E] truncate">{pb.description}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              rows={2}
              placeholder="Ask ops question, draft a kit, or type / for playbooks..."
              className="flex-1 resize-none rounded-xl border border-[#DCE9E1] bg-[#FAFBF9] px-3 py-2 text-[13px] text-[#0F172A] placeholder:text-[#7A877E] focus:outline-none focus:ring-2 focus:ring-[#0B5D2A]/20 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-10 w-10 rounded-xl bg-[#0B5D2A] hover:bg-[#1D4ED8] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#7A877E] px-0.5 gap-2">
            <span className="truncate">Enter to send · Shift+Enter newline · Ctrl+K / Ctrl+J</span>
            <span
              className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#DCE9E1] text-[#0B5D2A] font-mono font-bold"
              title={
                registeredToolCount > 0
                  ? `${registeredToolCount} registered tools synced with CraftoLearn`
                  : 'Synced with CraftoLearn capability manifest'
              }
            >
              Agent Synced · {manifestVersion}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
